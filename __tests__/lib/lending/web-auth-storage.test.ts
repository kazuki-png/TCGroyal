import {beforeEach,expect,it} from 'vitest';
import {getItemAsync,setItemAsync,deleteItemAsync} from '../../../mobile/src/secure-storage.web';
const auth={keychainService:'tcg-royal-supabase-auth'},access={keychainService:'tcg-royal-preview'};
beforeEach(()=>{localStorage.clear();sessionStorage.clear()});
it('retains auth and connection after closing a tab and removes both on logout',async()=>{
 await setItemAsync('session','fixture-session',auth);await setItemAsync('access','fixture-origin',access);
 sessionStorage.clear();expect(await getItemAsync('session',auth)).toBe('fixture-session');expect(await getItemAsync('access',access)).toBe('fixture-origin');
 await deleteItemAsync('session',auth);await deleteItemAsync('access',access);expect(await getItemAsync('session',auth)).toBeNull();expect(await getItemAsync('access',access)).toBeNull();
});
it('migrates tab-local PKCE verifier without making unrelated data persistent',async()=>{
 sessionStorage.setItem('tcg-web:tcg-royal-supabase-auth:verifier','fixture-verifier');
 expect(await getItemAsync('verifier',auth)).toBe('fixture-verifier');sessionStorage.clear();expect(await getItemAsync('verifier',auth)).toBe('fixture-verifier');
 await setItemAsync('draft','private-draft');sessionStorage.clear();expect(await getItemAsync('draft')).toBeNull();
});
