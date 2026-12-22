import sharp from 'sharp'
import {readFileSync} from 'node:fs'
import {journeys} from './journeys.mjs'

const folder='output/ui-review/'
const keys=process.argv.slice(2)
const screens=(keys.length?keys:Object.keys(journeys)).flatMap(key=>JSON.parse(readFileSync(folder+key+'.json','utf8')))
const cols=6, width=174,height=401
for(let index=0;index<screens.length;index+=24){
  const rows=screens.slice(index,index+24)
  const parts=[]
  for(const [i,row] of rows.entries()){
    const left=(i%cols)*width, top=Math.floor(i/cols)*height
    const input=await sharp(folder+row.frames[0]+'.webp').resize(width-4).png().toBuffer()
    parts.push({input,left,top:top+20})
    parts.push({input:Buffer.from('<svg width="174" height="20"><text font-family="Arial" font-size="12" x="5" y="14" fill="white">'+row.id+'</text></svg>'),left,top})
  }
  await sharp({create:{width:cols*width,height:Math.ceil(rows.length/cols)*height,channels:3,background:'#17324a'}}).composite(parts).png().toFile(folder+'sheet-'+index+'.png')
}
