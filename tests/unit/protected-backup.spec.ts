// @vitest-environment node
import { describe,it,expect } from 'vitest';
import { encryptBackup,decryptBackup,isProtectedBackup } from '../../src/services/protected-backup';
const password='Une phrase secrète 2026';
const original={format:'afriki-achats',articles:[{nom:'Article privé — العربية'}],commandes:[{numero:'C1',archivee:true}]};
describe('Sauvegardes protégées',()=>{
  it('chiffre, restaure Unicode, randomise sel et IV, et refuse un mauvais mot de passe',async()=>{
    const a=JSON.parse(await encryptBackup(original,password));
    const b=JSON.parse(await encryptBackup(original,password));
    expect(isProtectedBackup(a)).toBe(true);
    expect(a.salt).not.toBe(b.salt);expect(a.iv).not.toBe(b.iv);
    expect(JSON.stringify(a)).not.toContain('Article privé');
    expect(await decryptBackup(a,password)).toEqual(original);
    await expect(decryptBackup(a,'mauvais mot de passe')).rejects.toThrow('Mot de passe incorrect');
  },15000);
  it('refuse la falsification, les paramètres non supportés et les mots de passe courts',async()=>{
    const envelope=JSON.parse(await encryptBackup(original,password));
    const first=envelope.ciphertext[0]==='A'?'B':'A';
    await expect(decryptBackup({...envelope,ciphertext:first+envelope.ciphertext.slice(1)},password)).rejects.toThrow('endommagé');
    await expect(decryptBackup({...envelope,iterations:1},password)).rejects.toThrow('Version');
    await expect(encryptBackup(original,'court')).rejects.toThrow('12 caractères');
  },15000);
});
