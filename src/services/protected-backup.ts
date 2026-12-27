// Versioned, authenticated encryption. No passwords or plaintext are persisted by this module.
export const PROTECTED_FORMAT = 'afriki-achats-encrypted-backup';
const MAX_PLAIN = 50 * 1024 * 1024;
export const MAX_PROTECTED_BYTES = 70 * 1024 * 1024;
const ITERATIONS = 600000;
const encoder = new TextEncoder();
const aad = encoder.encode(PROTECTED_FORMAT + ':1:PBKDF2-SHA256:600000:AES-GCM-256');

export function encodeBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let at=0; at<bytes.length; at+=32768) chunks.push(String.fromCharCode(...bytes.subarray(at,at+32768)));
  return btoa(chunks.join(''));
}
function decodeBase64(value: unknown, max: number): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || value.length > Math.ceil(max/3)*4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length%4!==0) throw new Error('Format de sauvegarde protégée invalide.');
  const decoded=atob(value);
  const bytes=new Uint8Array(decoded.length);
  for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
  return bytes;
}
function cryptoApi() {
  if (!globalThis.crypto?.subtle) throw new Error('Chiffrement indisponible dans cet environnement sécurisé.');
  return globalThis.crypto;
}
async function derive(password:string,salt:Uint8Array<ArrayBuffer>) {
  const crypto=cryptoApi();
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptBackup(document:unknown,password:string):Promise<string>{
  if(password.length<12)throw new Error('Choisissez un mot de passe d’au moins 12 caractères.');
  const crypto=cryptoApi();
  const bytes=encoder.encode(JSON.stringify(document));
  if(bytes.length>MAX_PLAIN)throw new Error('La sauvegarde dépasse 50 Mo.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await derive(password,salt);
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,bytes);
  return JSON.stringify({format:PROTECTED_FORMAT,version:1,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,cipher:'AES-GCM-256',salt:encodeBase64(salt),iv:encodeBase64(iv),ciphertext:encodeBase64(new Uint8Array(ciphertext))});
}
export function isProtectedBackup(value:unknown):boolean{
  return !!value && typeof value==='object' && (value as Record<string,unknown>).format===PROTECTED_FORMAT;
}
export async function decryptBackup(value:unknown,password:string):Promise<unknown>{
  if(!isProtectedBackup(value))throw new Error('Ce fichier n’est pas une sauvegarde protégée Afriki.');
  const doc=value as Record<string,unknown>;
  if(doc.version!==1||doc.kdf!=='PBKDF2-SHA256'||doc.iterations!==ITERATIONS||doc.cipher!=='AES-GCM-256')throw new Error('Version de sauvegarde protégée non prise en charge.');
  const salt=decodeBase64(doc.salt,16),iv=decodeBase64(doc.iv,12),ciphertext=decodeBase64(doc.ciphertext,MAX_PLAIN+16);
  if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw new Error('Fichier protégé incomplet.');
  try{
    const key=await derive(password,salt);
    const plain=await cryptoApi().subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,ciphertext);
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
  }catch{throw new Error('Mot de passe incorrect ou fichier protégé endommagé. Aucune donnée modifiée.');}
}
