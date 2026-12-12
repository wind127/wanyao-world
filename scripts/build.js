import { build } from 'esbuild'
import sharp from 'sharp'
import { readFile, writeFile } from 'node:fs/promises'

// The release is one portable page so it also works on file:// without a server.
const result = await build({
  entryPoints: ['src/main.js'], bundle: true, write: false, format: 'iife',
  target: 'es2021', charset: 'utf8', legalComments: 'none'
})
const asset = async name => {
  const bytes = await sharp(`public/${name}.png`).webp({ quality: 92 }).toBuffer()
  return `url("data:image/webp;base64,${bytes.toString('base64')}")`
}
const css = (await Promise.all(['style','fate','fork','lab'].map(name=>readFile('src/'+name+'.css','utf8')))).join('\n')
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#142f30">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>万妖山 · 鹭江绘卷</title>
<style>
:root{--painting:${await asset('lujiang')};--portraits:${await asset('faces')}}
${css}
</style>
</head>
<body>
<header id="nav"></header>
<main>
<section id="map" aria-label="鹭江山河图">
<div id="scene"><div id="pins"></div></div>
<div class="patina"></div>
<div id="hud"></div>
</section>
<aside aria-label="人间见闻"><div id="feed"></div><div id="clock"></div></aside>
</main>
<dialog id="dialog" aria-labelledby="heading"></dialog>
<div role="status" id="toast" hidden></div>
<noscript>请启用 JavaScript 以游历鹭江。</noscript>
<script>${result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>`
await writeFile('index.html', html)
console.log('index.html 已生成，' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB')
