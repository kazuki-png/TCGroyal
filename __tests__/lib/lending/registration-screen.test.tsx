import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {SupabaseLogin} from '../../../mobile/src/screens/SupabaseLogin';

// Use the test renderer's React instance for hooks in the Expo package.
vi.mock('../../../mobile/node_modules/react/index.js', () => import('react'));
vi.mock('../../../mobile/node_modules/react-native/index.js', () => {
  const Box=({children}:{children:React.ReactNode})=><div>{children}</div>;
  return {View:Box, Text:Box, Pressable:({children,onPress,disabled}:{children:React.ReactNode;onPress:()=>void;disabled?:boolean})=>
    <button disabled={disabled} onClick={onPress}>{children}</button>};
});
vi.mock('../../../mobile/src/ui', () => ({
  ui: {},
  Field: ({label,value,onChangeText}: {label:string;value:string;onChangeText:(s:string)=>void}) =>
    <input aria-label={label} value={value} onChange={e=>onChangeText(e.target.value)}/>,
  Button: ({title,onPress}: {title:string;onPress:()=>void}) => <button onClick={onPress}>{title}</button>,
}));
vi.mock('../../../mobile/src/api', () => ({}));
vi.mock('../../../mobile/src/supabase-config', () => ({AUTH_REDIRECT_URL:'https://example.invalid/'}));
vi.mock('../../../mobile/src/supabase-auth', () => ({
  signupWithConfirmation: vi.fn().mockResolvedValue(undefined),
  supabaseAuth: {auth:{
    getSession:async()=>({data:{session:null}}),
    onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}}),
  }},
}));
afterEach(cleanup);
const props={accessUrl:'', onConnected:async()=>{}, disabled:false, onBusyChange:vi.fn(), recovering:false, onRecovered:vi.fn()};
it('closes the form on send, then shows just the login form on confirmation',async()=>{
 const {rerender}=render(<SupabaseLogin {...props}/>);
 fireEvent.click(screen.getByText('新規会員登録'));
 const email='person@example.invalid';
 for (const [label,value] of [['メールアドレス',email],['パスワード（8文字以上）','Test123!'],['パスワード（確認）','Test123!']]) {
   fireEvent.change(screen.getByLabelText(label),{target:{value}});
 }
 fireEvent.click(screen.getByText('確認メールを送信'));
 expect(await screen.findByText('メールをご確認ください')).toBeTruthy();
 expect(screen.queryByText('会員登録')).toBeNull();
 expect(screen.queryByDisplayValue('Test123!')).toBeNull();
 rerender(<SupabaseLogin key={1} {...props} confirmation={{email}}/>);
 expect(await screen.findByRole('button',{name:'ログイン'})).toBeTruthy();
 expect(screen.getByDisplayValue(email)).toBeTruthy();
 expect(screen.getByText(/メールアドレスの確認が完了/)).toBeTruthy();
 expect(screen.queryByText('メールをご確認ください')).toBeNull();
 expect(screen.queryByLabelText('パスワード（確認）')).toBeNull();
 rerender(<SupabaseLogin key={2} {...props} recovering/>);
 expect(await screen.findByText('新しいパスワードを設定')).toBeTruthy();
 expect(screen.queryByText(/メールアドレスの確認が完了/)).toBeNull();
});
