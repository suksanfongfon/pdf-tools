import {getDocument,GlobalWorkerOptions} from './pdf.mjs'
GlobalWorkerOptions.workerSrc='./pdf.worker.mjs'
const {PDFDocument,degrees}=PDFLib
const $=id=>document.getElementById(id)
let pages=[],busy=false
function count(){
 const n=pages.filter(p=>p.checked).length
 $('count').textContent='เลือก '+n+' จาก '+pages.length+' หน้า'
 $('save').disabled=!n
 $('all').textContent=n===pages.length?'ยกเลิกเลือกทั้งหมด':'เลือกทั้งหมด'
}
function show(){
 $('intro').hidden=!!pages.length
 $('editor').hidden=!pages.length
 $('grid').replaceChildren()
 pages.forEach((p,i)=>{
 const card=document.createElement('article')
 const label=document.createElement('label'),box=document.createElement('input')
 box.type='checkbox';box.checked=p.checked
 box.onchange=()=>{p.checked=box.checked;count()}
 label.append(box,' หน้า '+(p.index+1)+' · '+p.name)
 label.title=p.name
 card.append(p.canvas,label)
 function action(icon,title,fn,disabled=false){
 const b=document.createElement('button')
 b.textContent=icon;b.title=title;b.setAttribute('aria-label',title);b.disabled=disabled
 b.onclick=()=>{fn();show()}
 card.append(b)
 }
 const move=j=>pages.splice(j,0,...pages.splice(i,1))
 action('←','ย้ายไปก่อนหน้า',()=>move(i-1),!i)
 action('→','ย้ายไปถัดไป',()=>move(i+1),i===pages.length-1)
 action('↻','หมุน',()=>{
 p.angle=(p.angle+90)%360
 p.canvas.style.transform='rotate('+p.angle+'deg) scale('+(p.angle%180?0.65:1)+')'
 })
 action('×','ลบหน้า',()=>pages.splice(i,1))
 $('grid').append(card)
 })
 count()
}
async function load(files){
 if(busy||!files.length)return
 busy=true;$('editor').inert=true
 const errors=[]
 for(const file of files){
 let task
 try{
 const data=await file.arrayBuffer()
 const doc=await PDFDocument.load(data)
 task=getDocument({data:data.slice(0),isEvalSupported:false})
 const preview=await task.promise
 const batch=[]
 for(let index=0;index<preview.numPages;index++){
 $('status').textContent='กำลังอ่าน '+file.name+' หน้า '+(index+1)+' / '+preview.numPages
 const page=await preview.getPage(index+1)
 const v=page.getViewport({scale:1})
 const viewport=page.getViewport({scale:380/Math.max(v.width,v.height)})
 const canvas=document.createElement('canvas')
 canvas.width=viewport.width;canvas.height=viewport.height
 await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
 batch.push({name:file.name,doc,index,canvas,angle:0,checked:true})
 page.cleanup()
 }
 pages.push(...batch)
 }catch{errors.push('เปิด '+file.name+' ไม่ได้ โปรดตรวจสอบว่าเป็น PDF ที่ไม่ติดรหัสผ่าน')}
 finally{task?.destroy()}
 }
 $('status').textContent=errors.join('\n')
 busy=false;$('editor').inert=false;show()
}
document.querySelectorAll('.pick').forEach(b=>b.onclick=()=>{if(!busy)$('files').click()})
$('files').onchange=e=>{load([...e.target.files]);e.target.value=''}
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')}
window.ondragleave=()=>$('drop').classList.remove('over')
window.ondrop=e=>{e.preventDefault();window.ondragleave();load([...e.dataTransfer.files])}
$('reset').onclick=()=>{if(confirm('ล้างรายการทั้งหมดและเริ่มใหม่?')){pages=[];$('status').textContent='';show()}}
$('all').onclick=()=>{
 const value=!pages.every(p=>p.checked)
 pages.forEach(p=>p.checked=value);show()
}
$('save').onclick=async()=>{
 busy=true;$('editor').inert=true
 try{
 const out=await PDFDocument.create()
 for(const p of pages.filter(p=>p.checked)){
 const [page]=await out.copyPages(p.doc,[p.index])
 page.setRotation(degrees((page.getRotation().angle+p.angle)%360))
 out.addPage(page)
 }
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([await out.save()],{type:'application/pdf'}))
 a.download='PageMint.pdf';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch{$('status').textContent='สร้างไฟล์ไม่ได้ ลองเลือกจำนวนหน้าน้อยลง'}
 finally{busy=false;$('editor').inert=false}
}
