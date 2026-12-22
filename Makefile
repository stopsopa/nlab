h: j# show any help that is available
	@echo more info: https://github.com/stopsopa/nlab

c: # run local server to browse coverage
	@node server.js --log 15 --dir coverage

cc: # run local server for general testing
	@nodemon -e js,html server.js --log 15

pnpm:
	/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm install

j: # just run tests once
	@/bin/bash test.sh --help

nt: # test .npmignore
	@pnpm pack

style_list:
	/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm run style:list	

style_check:
	/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm run style:check	

style_fix:
	/bin/bash bash/swap-files-v2.sh package.json package.dev.json -- pnpm run style:fix	

testall:
	/bin/bash testall.sh	
