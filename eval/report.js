import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { ROOT, names, level } from './lib/core.js'

export async function page({current,base,extra}) {
  const template=await readFile(join(ROOT,'eval','report.html'),'utf8')
  const art=await sharp(join(ROOT,'public','lujiang.png')).webp({quality:73}).toBuffer()
  const data=JSON.stringify({current,base,extra,names,level}).replaceAll('<','\\u003c')
  return template.replace('/*ART*/',()=>art.toString('base64')).replace('/*DATA*/',()=>data)
}
