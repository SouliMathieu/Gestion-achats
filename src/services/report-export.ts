import { formatMoney, type PurchaseReport } from './purchase-analytics';

const encoder=new TextEncoder();
const header=['Commande','Date','Fournisseur','Statut','Devise','Articles','Transport','Total'];
const rowsFor=(report:PurchaseReport)=>
  report.rows.map(row=>[row.number,row.date,row.supplier,row.status,row.currency,row.articles,row.transport,row.total]);
const summaryFor=(report:PurchaseReport):Array<Array<string|number>>=>[
  ['Afriki Achats — Rapport des achats'],['Période',report.period],['Fournisseur',report.supplier],
  ['Statut',report.status],['Devise',report.currency],['Recherche',report.search],
  ['Généré',report.generatedAt],['Commandes',report.rows.length],['Devise','Nombre de commandes','Total'],
  ...report.totals.map(t=>[t.devise,t.count,t.total])
];
function csvCell(value:string|number):string {
  if(typeof value==='number')return value.toFixed(2).replace('.',',');
  // Prevent spreadsheet formula injection from a supplier name or command number.
  const safe=/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(value)?"'"+value:value;
  return '"'+safe.replace(/"/g,'""')+'"';
}
export function reportCsv(report:PurchaseReport):Uint8Array {
  return encoder.encode('\uFEFF'+[header,...rowsFor(report),[],['Totaux par devise'],['Devise','Nombre de commandes','Total'],...report.totals.map(t=>[t.devise,t.count,t.total])].map(row=>row.map(csvCell).join(';')).join('\r\n'));
}

// Remove characters forbidden by XML 1.0.
// eslint-disable-next-line no-control-regex
const xmlEsc=(text:string)=>text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const xmlHead='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const spreadsheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function col(index:number):string{let s='';for(let n=index+1;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function sheet(rows:Array<Array<string|number>>, widths:number[], freeze=false):string {
  return xmlHead+'<worksheet xmlns="'+spreadsheet+'">'+(freeze?'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':'')+
    '<cols>'+widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('')+'</cols><sheetData>'+
    rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
      const ref=col(j)+(i+1);
      return typeof v==='number'?'<c r="'+ref+'" s="'+(Number.isInteger(v)?0:2)+'"><v>'+v+'</v></c>':
      '<c r="'+ref+'" t="inlineStr"'+(i===0?' s="1"':'')+'><is><t xml:space="preserve">'+xmlEsc(v)+'</t></is></c>';
    }).join('')+'</row>').join('')+'</sheetData>'+(freeze&&rows.length>1?'<autoFilter ref="A1:'+col(widths.length-1)+rows.length+'"/>':'')+'</worksheet>';
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++) c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes:Uint8Array){let crc=0xffffffff;for(const b of bytes) crc=(crc>>>8)^crcTable[(crc^b)&255];return (crc^0xffffffff)>>>0;}
function concat(parts:Uint8Array[]):Uint8Array{const out=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;}
// ZIP store (no compression), deterministic, UTF-8 file names and correct CRC-32.
function zip(files:Record<string,string>):Uint8Array{
  const local:Uint8Array[]=[];const central:Uint8Array[]=[];let offset=0;
  for(const [name,value] of Object.entries(files)){
    const n=encoder.encode(name),data=encoder.encode(value),crc=crc32(data);
    const lh=new Uint8Array(30);const l=new DataView(lh.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);
    l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);
    const ch=new Uint8Array(46);const c=new DataView(ch.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);
    c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,n.length,true);c.setUint32(42,offset,true);
    local.push(lh,n,data);central.push(ch,n);offset+=lh.length+n.length+data.length;
  }
  const directory=concat(central),end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);
  e.setUint32(12,directory.length,true);e.setUint32(16,offset,true);
  return concat([...local,directory,end]);
}
export function reportXlsx(report:PurchaseReport):Uint8Array {
  const contentTypes=xmlHead+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>';
  const rel=(entries:string)=>xmlHead+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+entries+'</Relationships>';
  const r=(id:string,type:string,target:string)=>'<Relationship Id="'+id+'" Type="'+relationships+'/'+type+'" Target="'+target+'"/>';
  const styles=xmlHead+'<styleSheet xmlns="'+spreadsheet+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4056A1"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  return zip({
    '[Content_Types].xml':contentTypes,
    '_rels/.rels':rel(r('rId1','officeDocument','xl/workbook.xml')),
    'xl/workbook.xml':xmlHead+'<workbook xmlns="'+spreadsheet+'" xmlns:r="'+relationships+'"><sheets><sheet name="Commandes" sheetId="1" r:id="rId1"/><sheet name="Synthèse" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':rel(r('rId1','worksheet','worksheets/sheet1.xml')+r('rId2','worksheet','worksheets/sheet2.xml')+r('rId3','styles','styles.xml')),
    'xl/styles.xml':styles,
    'xl/worksheets/sheet1.xml':sheet([header,...rowsFor(report)],[25,14,36,20,12,16,16,16],true),
    'xl/worksheets/sheet2.xml':sheet(summaryFor(report),[30,50,20])
  });
}

// The PDF uses rendered pages, preserving Unicode glyphs (including Arabic supplier names).
// A4 landscape; each JPEG is embedded in a standard PDF image object.
export function pdfFromJpegs(images:{bytes:Uint8Array;width:number;height:number}[]):Uint8Array {
  if(!images.length)throw new Error('Aucune page PDF.');
  const pieces:Uint8Array[]=[];const offsets=[0];let length=0;
  const add=(part:string|Uint8Array)=>{const bytes=typeof part==='string'?encoder.encode(part):part;pieces.push(bytes);length+=bytes.length;};
  const object=(id:number,text:string,stream?:Uint8Array)=>{offsets[id]=length;add(id+' 0 obj\n'+text);if(stream){add('\nstream\n');add(stream);add('\nendstream');}add('\nendobj\n');};
  add('%PDF-1.4\n% Afriki\n');object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  images.forEach((image,i)=>{
    const id=3+i*3;
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /P '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
    object(id+1,'<< /Type /XObject /Subtype /Image /Width '+image.width+' /Height '+image.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.bytes.length+' >>',image.bytes);
    const content=encoder.encode('q 842 0 0 595 0 0 cm /P Do Q');
    object(id+2,'<< /Length '+content.length+' >>',content);
  });
  const xref=length;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join(''));
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return concat(pieces);
}

export async function reportPdf(report:PurchaseReport):Promise<Uint8Array> {
  const W=1120,H=792,scale=2,margin=36;const widths=[145,94,205,132,64,132,132,144];
  const labels=['Commande','Date','Fournisseur','Statut','Devise','Articles','Transport','Total'];
  const pages:{bytes:Uint8Array;width:number;height:number}[]=[];
  const canvas=document.createElement('canvas');canvas.width=W*scale;canvas.height=H*scale;
  const drawing=canvas.getContext('2d');if(!drawing)throw new Error('Génération PDF non disponible.');
  const context:CanvasRenderingContext2D=drawing;
  context.scale(scale,scale);
  let y=0; let page=0;
  const draw=(text:string,x:number,baseline:number,size=14,color='#183052',bold=false,align:CanvasTextAlign='left')=>{
    context.font=(bold?'600 ':'')+size+'px Arial, sans-serif';context.fillStyle=color;context.textAlign=align;context.fillText(text,x,baseline);
  };
  function wrap(text:string,width:number,max=3):string[]{
    context.font='13px Arial, sans-serif';
    const result:string[]=[];let line='';
    for(const char of Array.from(text)){
      if(char==='\n'||(line && context.measureText(line+char).width>width)){result.push(line);line=char==='\n'?'':char;}else line+=char;
      if(result.length>=max){const last=result[max-1];let shortened=last;while(context.measureText(shortened+'…').width>width&&shortened)shortened=shortened.slice(0,-1);result[max-1]=shortened+'…';return result;}
    }
    result.push(line);return result;
  }
  const newPage=()=>{
    page++;context.fillStyle='#ffffff';context.fillRect(0,0,W,H);
    draw('AFRIKI ACHATS',margin,45,20,'#4056a1',true);draw('Rapport des achats',margin,75,25,'#183052',true);
    draw('Période : '+report.period,margin,101,13);
    const criteria=wrap('Fournisseur : '+report.supplier+'  |  Statut : '+report.status+'  |  Devise : '+report.currency, W-margin*2,2);
    criteria.forEach((line,i)=>draw(line,margin,121+i*17,13));
    draw('Commandes actives : '+report.rows.length+' • archives exclues • transport inclus',margin,158,13);
    let sy=178;
    if(report.search){draw('Recherche : '+wrap(report.search,W-margin*2,1)[0],margin,sy,12);sy+=18;}
    for(const total of report.totals){draw(total.devise+' : '+formatMoney(total.total)+'  ('+total.count+' commande(s))',margin,sy,14,'#183052',true);sy+=20;}
    y=sy+11;context.fillStyle='#4056a1';context.fillRect(margin,y,W-margin*2,30);
    let x=margin;labels.forEach((label,i)=>{draw(label,x+6,y+20,12,'#ffffff',true);x+=widths[i];});y+=30;
    draw('Afriki Achats · '+report.generatedAt.slice(0,10),margin,H-25,11,'#637188');
    draw('Page '+page,W-margin,H-25,11,'#637188',false,'right');
  };
  const finish=async()=>{
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88));
    if(!blob)throw new Error('Échec du rendu PDF.');
    pages.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height});
  };
  newPage();
  for(const [index,row] of report.rows.entries()){
    const cell=[row.number,row.date,row.supplier,row.status,row.currency,formatMoney(row.articles),formatMoney(row.transport),formatMoney(row.total)];
    const lines=cell.map((v,i)=>wrap(v,widths[i]-12));const height=Math.max(30,lines.reduce((max,l)=>Math.max(max,l.length),1)*16+10);
    if(y+height>H-48){await finish();newPage();}
    if(index%2===0){context.fillStyle='#f2f5fb';context.fillRect(margin,y,W-margin*2,height);}
    let x=margin;lines.forEach((ls,i)=>{ls.forEach((l,j)=>draw(l,i>=5?x+widths[i]-6:x+6,y+17+j*16,13,'#183052',i===7,i>=5?'right':'left'));x+=widths[i];});
    y+=height;
  }
  if(!report.rows.length)draw('Aucune commande pour cette sélection.',margin,y+28,14);
  await finish();canvas.width=0;canvas.height=0;
  return pdfFromJpegs(pages);
}
