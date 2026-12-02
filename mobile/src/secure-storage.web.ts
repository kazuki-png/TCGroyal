import type {SecureStoreOptions} from 'expo-secure-store';
export type {SecureStoreOptions} from 'expo-secure-store';
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 0;
// Persist authentication across tabs; Web Storage is not encrypted.
const scoped=(key:string,options?:SecureStoreOptions)=>`tcg-web:${options?.keychainService??'default'}:${key}`;
const persistent=(options?:SecureStoreOptions)=>['tcg-royal-supabase-auth','tcg-royal-preview'].includes(options?.keychainService??'');
export async function getItemAsync(key:string,options?:SecureStoreOptions){
 const name=scoped(key,options);if(!persistent(options))return sessionStorage.getItem(name);
 const saved=localStorage.getItem(name);if(saved!==null)return saved;
 const previous=sessionStorage.getItem(name);
 if(previous!==null){localStorage.setItem(name,previous);sessionStorage.removeItem(name)}
 return previous;
}
export async function setItemAsync(key:string,value:string,options?:SecureStoreOptions){const name=scoped(key,options);(persistent(options)?localStorage:sessionStorage).setItem(name,value);if(persistent(options))sessionStorage.removeItem(name)}
export async function deleteItemAsync(key:string,options?:SecureStoreOptions){const name=scoped(key,options);if(persistent(options))localStorage.removeItem(name);sessionStorage.removeItem(name)}
