#
# Runs unit tests of this library with the node.js builtin test runner (node:test + node:assert).
# Replacement of jest.sh: jest was removed from the project, nothing but node itself is needed to run tests.
#
# What it does:
#   1. loads .env and validates NODE_API_HOST, NODE_API_PORT, CRASH_PORT
#      then runs transpile.sh: src/**/*.ts -> .js + .d.ts next to it (tests import generated .js)
#   2. starts two instances of tests/server.js (NODE_API_PORT and CRASH_PORT), needed by lightFetch tests
#   3. runs "node --test" one file at a time (servers are shared between test files)
#   4. on node >= 22 collects coverage of src/** : text table on stdout (parsed by bash/node/coverage-badge.js)
#      and coverage/lcov.info
#   5. kills servers on exit
#
# NOTICE: files *.jasmine.unit.js are NOT picked up by default yet, these still use jasmine/jest style
#         globals (expect) and are executed in the browser by jasmine/test.sh.
#         Files *.jasmine.unit.ts ARE picked up: written for node:test + node:assert and executed in both
#         environments (in the browser through shims jasmine/lib/node-test.ts and jasmine/lib/node-assert.ts).
#
# Usage (from any directory, script goes to its own directory first):
#
#   /bin/bash test.sh
#       all tests/**/*.unit.js and tests/**/*.unit.ts (except *.jasmine.unit.js) + coverage
#       tests in typescript are executed directly by node (type stripping, node >= 22.18)
#   /bin/bash test.sh --help
#   /bin/bash test.sh tests/nlab/cmd.unit.js
#       just one file
#   /bin/bash test.sh tests/nlab
#       all test files found in directory
#   /bin/bash test.sh -t 'lightFetch - timeout'
#       only tests with name matching given pattern (node --test-name-pattern)
#   /bin/bash test.sh --watch [tests/nlab/cmd.unit.js]
#       rerun on change, no coverage
#   JUST_TESTS=true /bin/bash test.sh tests/nlab/aes256.unit.js
#       don't start servers - faster, for tests which don't need them
#
# Any other argument starting with "-" is passed to node as is.
#
# Exit code: 0 - all tests passed, otherwise exit code of node --test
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

RED=$'\033[31m'
GREEN=$'\033[32m'
RESET=$'\033[0m'

cd "${_DIR}"

_ENV="${_DIR}/.env"

if [[ ! -f "${_ENV}" ]]; then

  echo "${0} error: _ENV=>${_ENV}< is not a file"

  exit 1
fi

eval "$(/bin/bash bash/exportsource.sh "${_ENV}")"

if [[ "${NODE_API_HOST}" = "" ]]; then

  echo "${0} error: NODE_API_HOST is not defined"

  exit 1
fi

if [[ "${NODE_API_PORT}" = "" ]]; then

  echo "${0} error: NODE_API_PORT is not defined"

  exit 1
fi

if [[ "${CRASH_PORT}" = "" ]]; then

  echo "${0} error: CRASH_PORT is not defined"

  exit 1
fi

if [[ "${1}" = "--help" ]]; then

  cat <<EOF

    /bin/bash ${0} --help
    /bin/bash ${0} --watch                 ## rerun tests on every change (no coverage)
    /bin/bash ${0} [--watch] tests/...     ## will run one test file or dir with tests
    /bin/bash ${0} -t 'filter test'        ## this will run only tests matching the provided string
    JUST_TESTS=true /bin/bash ${0}         ## don't start test servers

EOF

  exit 0
fi

NODE_ARGS=()
FILES=()
WATCH="0"

while [[ "${#}" -gt 0 ]]; do
  case "${1}" in
    -t)
      if [[ "${2}" = "" ]]; then

        echo "${0} error: -t requires a value"

        exit 1
      fi
      NODE_ARGS+=("--test-name-pattern=${2}")
      shift
      ;;
    --watch|--watchAll)
      WATCH="1"
      ;;
    -*)
      NODE_ARGS+=("${1}")
      ;;
    *)
      if [[ -d "${1}" ]]; then
        while IFS="\n" read -r LINE; do
          FILES+=("${LINE}")
        done <<< "$(find "${1}" -type f \( -name '*.unit.js' -o -name '*.unit.ts' \) ! -name '*.jasmine.unit.js' | sort)"
      elif [[ -f "${1}" ]]; then
        FILES+=("${1}")
      else

        echo "${0} error: argument =>${1}< is not a file nor a directory"

        exit 1
      fi
      ;;
  esac
  shift
done

if [[ "${#FILES[@]}" = "0" ]]; then
  while IFS="\n" read -r LINE; do
    FILES+=("${LINE}")
  done <<< "$(find tests -type f \( -name '*.unit.js' -o -name '*.unit.ts' \) ! -name '*.jasmine.unit.js' | sort)"
fi

if [[ "${FILES[0]}" = "" ]]; then

  echo "${0} error: no test files found"

  exit 1
fi

if [[ "${WATCH}" = "1" ]]; then
  NODE_ARGS+=("--watch")
else
  NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"

  # --test-coverage-include and lcov reporter are available from node 22
  if [[ "${NODE_MAJOR}" -ge 22 ]]; then
    mkdir -p coverage

    NODE_ARGS+=(
      "--experimental-test-coverage"
      "--test-coverage-include=src/**"
      "--test-reporter=spec"
      "--test-reporter-destination=stdout"
      "--test-reporter=lcov"
      "--test-reporter-destination=coverage/lcov.info"
    )
  fi
fi

set -e

/bin/bash transpile.sh

if [[ "${JUST_TESTS}" = "" ]]; then
  node "bash/node/is-port-free.js" "${NODE_API_HOST}:${NODE_API_PORT}" --verbose
  node "bash/node/is-port-free.js" "${NODE_API_HOST}:${CRASH_PORT}" --verbose
fi

function cleanup {

  echo cleaning ...

  if [[ "${JUST_TESTS}" = "" ]]; then
    kill -9 "${PID1}" 1> /dev/null 2> /dev/null || :

    kill -9 "${PID2}" 1> /dev/null 2> /dev/null || :
  fi

  sleep 0.3
}

trap cleanup EXIT;

if [[ "${JUST_TESTS}" = "" ]]; then
  node tests/server.js NODE_API_PORT &
  PID1="${!}"
  echo "PID1: ${PID1}"

  node tests/server.js CRASH_PORT &
  PID2="${!}"
  echo "PID2: ${PID2}"
  sleep 2
fi

set +e

cat <<EOF
${GREEN}

    executing tests:
        node --test --test-concurrency=1 ${NODE_ARGS[@]} ${FILES[@]}

${RESET}
EOF

node --test --test-concurrency=1 "${NODE_ARGS[@]}" "${FILES[@]}"

STATUS="${?}"

if [[ "${STATUS}" = "0" ]]; then

  cat <<EOF
${GREEN}

    Tests passed

${RESET}
EOF

else

  cat <<EOF
${RED}

    Tests crashed

${RESET}
EOF

  echo "${0} error: node --test exit code STATUS=>${STATUS}<"

  exit "${STATUS}"
fi
