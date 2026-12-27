import { Capacitor, registerPlugin } from '@capacitor/core';
import { encodeBase64 } from './protected-backup';
type SaveResult='saved'|'downloaded'|'cancelled'|'shared';
interface NativeExport{
  save(options:{name:string;mime:string;base64:string}):Promise<{result:SaveResult}>;
  share(options:{name:string;mime:string;base64:string}):Promise<{result:SaveResult}>;
}
const native=registerPlugin<NativeExport>('DocumentExport');
export const isAndroidExport=()=>Capacitor.getPlatform()==='android';
export async function saveDocument(name:string,mime:string,bytes:Uint8Array,share=false):Promise<SaveResult>{
  if(bytes.length>70*1024*1024)throw new Error('Fichier trop volumineux (70 Mo maximum).');
  if(isAndroidExport()){
    const options={name,mime,base64:encodeBase64(bytes)};
    return (await (share?native.share(options):native.save(options))).result;
  }
  const blob=new Blob([new Uint8Array(bytes)],{type:mime});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  return 'downloaded';
}
