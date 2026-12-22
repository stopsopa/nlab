// github edit  : https://github.com/stopsopa/xx/edit/main/templates/xx.ts

// in order to run any xx command with custom export env var:
// (shopt -s expand_aliases; export ENVFILE=.env.ci; xx "docker up")

// 🚀 -
// ✅ -
// ⚙️  -
// 🗑️  -
// 🛑 -
// to call other xx commands from inside any xx command use:
//    shopt -s expand_aliases && source ~/.bashrc
// after that just do:
//   xx <command_name>
const S = "\\";
const GRAY = "\x1b[38;5;244m",
  BLACK = "\x1b[30m",
  RED = "\x1b[31m",
  GREEN = "\x1b[32m",
  YELLOW = "\x1b[33m",
  BLUE = "\x1b[34m",
  MAGENTA = "\x1b[35m",
  CYAN = "\x1b[36m",
  WHITE = "\x1b[37m",
  BOLD = "\x1b[1m",
  REVERSE = "\x1b[7m",
  RESET = "\x1b[0m";

const enter = `printf '\n${GREEN}Press Enter to continue (any other key exits)...${RESET}\n';old=$(stty -g);stty -icanon -echo
IFS= read -r -n1 k 2>/dev/null||IFS= read -r k;stty "$old"
[ -n "$k" ]&&exit 0;`;

const esc = `printf '\n${GREEN}Press any key to continue (Esc to exit)...${RESET}\n';old=$(stty -g);stty -icanon -echo
IFS= read -r -n1 k 2>/dev/null||IFS= read -r k;stty "$old"
[ "$k" = "$(printf '\\033')" ]&&exit 0;`;

type Command = {
  // required. Shell script, written to xx_generated.sh and executed with /bin/bash
  command: string;
  // default: name of the command. Shown under the menu for the selected row
  description?: string;
  // default: false = run straight away
  // true = ask "Run command?" first (XX_CONFIRM=false skips the question)
  confirm?: boolean;
  // default: false = executed with /bin/bash as a separate process
  // true = sourced in the current shell (cd, export, source venv/bin/activate stay after it ends)
  source?: boolean;
  // default: 0. Lower goes first: negative = top, positive = bottom
  // commands with the same order stay in the order of this file
  order?: number;
};

type Commands = Record<string, Command>;

type Ctx = {
  // arguments given after the name of the command: xx <name> [args]
  args: string[];
  // directory xx was called in. The script of the command is executed there,
  // also when this file lives somewhere else (xx --config <path>, XX_CONFIG)
  cwd: string;
  // absolute path of this file
  configPath: string;
  // absolute path of the directory of this file, to reach files living next to it:
  //   command: `/bin/bash "${ctx.configDir}/xx/tool.sh" "\${@}"`
  configDir: string;
};

export default (setup: Commands, ctx: Ctx): Commands => {
  return {
    help: {
      command: `
source .env
        
cat <<EEE

  🐙 GitHub: $(git ls-remote --get-url origin | awk '{\$1=\$1};1' | tr -d '\\n' | sed -E 's/git@github\\.com:([^/]+)\\/(.+)\\.git/https:\\/\\/github.com\\/\\1\\/\\2/g')

  test server http://0.0.0.0:\${NODE_API_PORT}
      # uncomment JUST_TESTS=true for testing without servers

EEE

      `,
      description: "Status of all things",
      confirm: false,
    },
    [`test.sh`]: {
      command: `
set -e
/bin/bash test.sh --help
`,
      description: `help of test.sh - unit tests with node:test`,
      confirm: false,
    },
    [`testall.sh`]: {
      command: `
set -e
/bin/bash testall.sh 
`,
      description: `all tests: test.sh (node:test) then jasmine/test.sh (browser)`,
      confirm: false,
    },
    [`transpile`]: {
      command: `
set -e
/bin/bash transpile.sh "\${@}"
`,
      description: `src/**/*.ts -> .js + .d.ts next to it (tsc). Argument --check fails when generated files were stale`,
    },
    [`jasmine`]: {
      command: `
set -e   
export NODE_OPTIONS=""  
cat <<EEE

/bin/bash jasmine/test.sh --env .env

NODE_API_PORT=4273 /bin/bash jasmine/test.sh --env .env -- --target docker

NODE_API_PORT=4273 /bin/bash jasmine/test.sh ${S}${S}
      --env .env ${S}${S}
      --filter "grep xor.jasmine.unit.js" ${S}${S}
      -- --target docker 

NODE_API_PORT=4273 /bin/bash jasmine/test.sh ${S}${S}
      --stay ${S}${S}
      --env .env ${S}${S}
      --test tests/nlab/xor.jasmine.unit.js ${S}${S}
      --  ${S}${S}
      -- --debug

NODE_API_PORT=4273 /bin/bash jasmine/test.sh ${S}${S}
      --stay ${S}${S}
      --env .env ${S}${S}
      --filter "grep xor.jasmine.unit.js" ${S}${S}
      --  ${S}${S}
      -- --debug

EEE
`,
      description: `helper script running jasmine tests in the browser`,
      confirm: false,
    },
    [`test server`]: {
      command: `
set -e
source .env
if [ "\${NODE_API_PORT}" = "" ]; then
  echo NODE_API_PORT not defined
  exit 1
fi
node_modules/.bin/nodemon -e js,html server.js --log 15 --port "\${NODE_API_PORT}"
`,
      description: `test server`,
      confirm: false,
    },
    [`pnpm`]: {
      command: `
set -e
cat <<EEE

/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm install

EEE
read -n 1

/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm install
pnpm exec husky install
`,
      description: `install dev dependencies (package.dev.json) with pnpm`,
      confirm: false,
    },
    [`pnpm pack`]: {
      command: `
set -e
pnpm pack
`,
      description: `pnpm pack`,
      confirm: false,
    },
    [`style list`]: {
      command: `
set -e
/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm run style:list	
`,
      description: `style list`,
      confirm: false,
    },
    [`style check`]: {
      command: `
set -e
/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm run style:check	
`,
      description: `style check`,
      confirm: false,
    },
    [`style fix`]: {
      command: `
set -e
/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm run style:fix	
`,
      description: `style fix`,
      confirm: false,
    },
    ...setup,
  };
};
