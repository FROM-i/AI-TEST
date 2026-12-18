const fs=require('node:fs')
fs.copyFileSync('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2','public/font.woff2')

const archivo='node_modules/@fontsource/archivo-black/'
fs.copyFileSync(archivo+'files/archivo-black-latin-400-normal.woff2','public/archivo.woff2')
fs.copyFileSync(archivo+'LICENSE','public/archivo-license.txt')
