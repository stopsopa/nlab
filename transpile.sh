#
# Transpiles libraries written in typescript (src/**/*.ts) to javascript, right next to the source:
#
#   src/extractJson.ts  ->  src/extractJson.js    (commonjs, what "require('nlab/extractJson')" loads)
#                           src/extractJson.d.ts  (types, see "exports" in package.json)
#
# Why: the package is published as plain commonjs files from src/ (no build directory), so every library
# written in typescript needs its .js and .d.ts twin there. Twins are generated - never edit them by hand,
# edit .ts and run this script. Twins are committed to the repository, test.sh runs this script before tests,
# CI fails when committed twins differ from freshly generated ones.
#
# Source files use "export = something;" to get "module.exports = something" in commonjs, the same
# shape all handwritten libraries in src/ have. Because of that syntax node can't execute src/*.ts directly
# (type stripping doesn't support it): tests import the generated .js through "nlab/<name>.js".
#
# tsc does type checking too: type error = non zero exit code.
# Generated files are formatted with prettier at the end, so "style check" of the project accepts them.
#
# Usage (from any directory, script goes to its own directory first):
#
#   /bin/bash transpile.sh
#       transpile all src/**/*.ts (except *.d.ts)
#   /bin/bash transpile.sh --check
#       transpile and then fail if git sees any change in src/ - generated files were not up to date
#

_SHELL="$(ps -p $$ -o comm=)"; # bash || sh || zsh
_SHELL="$(basename ${_SHELL//-/})"
case ${_SHELL} in
  zsh)
    _DIR="$( cd "$( dirname "${(%):-%x}" )" && pwd -P )"
    _0="$( basename "${(%):-%N}" )"
    _SCRIPT="${(%):-%N}"
    _BINARY="/bin/zsh"
    ;;
  sh)
    # be carefull this will not work when sourcing this file in sh shell
    # will though work when called /bin/sh my_script.sh from any shell
    _DIR="$( cd "$( dirname "${0}" )" && pwd -P )"
    _0="$( basename "${0}" )"
    _SCRIPT="${0}"
    _BINARY="/bin/sh"
    ;;
  *)
    _DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd -P )"
    _0="$( basename "${BASH_SOURCE[0]}" )"
    _SCRIPT="${BASH_SOURCE[0]}"
    _BINARY="/bin/bash"
    ;;
esac
_PWD="$(pwd)"

cd "${_DIR}"

if [[ ! -f "node_modules/.bin/tsc" ]]; then

  echo "${0} error: node_modules/.bin/tsc doesn't exist, install dependencies first: /bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm install"

  exit 1
fi

FILES=()

while IFS="\n" read -r LINE; do
  if [[ "${LINE}" != "" ]]; then
    FILES+=("${LINE}")
  fi
done <<< "$(find src -type f -name '*.ts' ! -name '*.d.ts' | sort)"

if [[ "${#FILES[@]}" = "0" ]]; then

  echo "${0}: no src/**/*.ts files found, nothing to transpile"

  exit 0
fi

NODE_OPTIONS="" node_modules/.bin/tsc \
  --declaration \
  --target es2020 \
  --module commonjs \
  --strict \
  --skipLibCheck \
  --newLine lf \
  "${FILES[@]}"

STATUS="${?}"

if [[ "${STATUS}" != "0" ]]; then

  echo "${0} error: tsc exit code STATUS=>${STATUS}<"

  exit "${STATUS}"
fi

GENERATED=()

for FILE in "${FILES[@]}"; do
  GENERATED+=("${FILE%.ts}.js" "${FILE%.ts}.d.ts")
done

NODE_OPTIONS="" node_modules/.bin/prettier --config prettier.config.cjs --log-level warn --write "${GENERATED[@]}"

STATUS="${?}"

if [[ "${STATUS}" != "0" ]]; then

  echo "${0} error: prettier exit code STATUS=>${STATUS}<"

  exit "${STATUS}"
fi

echo "${0}: transpiled ${#FILES[@]} file(s): ${FILES[*]}"

if [[ "${1}" = "--check" ]]; then

  CHANGED="$(git status --porcelain -- src)"

  if [[ "${CHANGED}" != "" ]]; then

    cat <<EEE
${0} error: generated files in src/ are not up to date with their .ts sources, run /bin/bash transpile.sh and commit:

${CHANGED}

EEE

    exit 1
  fi

  echo "${0}: generated files are up to date"
fi
