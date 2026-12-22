import {useState} from 'react'
import {afterEach,describe,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import type {CollateralItem} from '@/lib/lending/collateral-types'
vi.mock('../../../mobile/node_modules/react/index.js',()=>vi.importActual('react'))
vi.mock('../../../mobile/node_modules/react-native/index.js',()=>({
 TextInput:({accessibilityLabel,value,onChangeText}:{accessibilityLabel:string;value:string;onChangeText:(text:string)=>void})=><input aria-label={accessibilityLabel} value={value} onChange={event=>onChangeText(event.target.value)}/>,
 Modal:({children,visible}:{children:React.ReactNode;visible:boolean})=>visible?<div>{children}</div>:null,
 ScrollView:({children}:{children:React.ReactNode})=><div>{children}</div>,View:({children}:{children:React.ReactNode})=><div>{children}</div>,Text:({children}:{children:React.ReactNode})=><span>{children}</span>,
 Image:({accessible}:{accessible?:boolean})=>accessible===false?null:<span role="img" aria-label="card"/>,ActivityIndicator:()=> <span>loading</span>,Keyboard:{dismiss:vi.fn()},useWindowDimensions:()=>({width:390,fontScale:1}),
 Pressable:({children,onPress,accessibilityLabel}:{children:React.ReactNode;onPress:()=>void;accessibilityLabel:string})=><button aria-label={accessibilityLabel} onClick={onPress}>{children}</button>,
}))
vi.mock('../../../mobile/node_modules/expo-crypto/build/Crypto.js',()=>({randomUUID:()=>crypto.randomUUID()}))
vi.mock('../../../mobile/src/ui.tsx',()=>({ui:{},RoyalSwitch:({value,onValueChange}:{value:boolean;onValueChange:(value:boolean)=>void})=><input type="checkbox" aria-label="査定依頼の登録に同意する" checked={value} onChange={event=>onValueChange(event.target.checked)}/>,yen:(value:number)=>'¥'+value.toLocaleString('ja-JP'),Button:({title,onPress,disabled}:{title:string;onPress:()=>void;disabled?:boolean})=><button onClick={onPress} disabled={disabled}>{title}</button>,Field:({label,value,onChangeText}:{label:string;value:string;onChangeText:(value:string)=>void})=><input aria-label={label} value={value} onChange={event=>onChangeText(event.target.value)}/>}))
vi.mock('../../../mobile/src/screens/CardCapture.tsx',()=>({CardCapture:({onCapture,onManual}:{onCapture:(uri:string)=>void;onManual:()=>void})=><><button onClick={()=>onCapture('file:///fixture.jpg')}>撮影して検索</button><button onClick={onManual}>手動で検索</button></>}))
vi.mock('../../../mobile/src/image-upload.ts',()=>({appendImageFile:(form:FormData)=>form.append('file',new Blob(['fixture'],{type:'image/jpeg'}),'fixture.jpg')}))
vi.mock('../../../mobile/src/use-app-back.ts',()=>({useAppBack:()=>{}}))
vi.mock('../../../mobile/src/screens/ReferenceEstimate.tsx',()=>({ReferenceEstimate:({estimate}:{estimate:{amountJpy:number}|null})=><span>{estimate?'参考額 '+estimate.amountJpy:'参考額を計算中'}</span>}))
const api=vi.hoisted(()=>vi.fn())
const pickImage=vi.hoisted(()=>vi.fn())
vi.mock('../../../mobile/node_modules/expo-image-picker/src/ImagePicker.ts',()=>({launchImageLibraryAsync:pickImage}))
vi.mock('../../../mobile/src/api.ts',()=>({lendingApi:api}))
import {ApplicationScreen} from '../../../mobile/src/screens/ApplicationScreen'
const card={id:'external:123',kind:'external',productId:'123',cardUid:null,name:'ピカチュウ',cardNumber:'132/106',category:'pokemon',imageUrl:'https://cdn.snkrdunk.com/card.webp'}
function Harness({onCameraModeChange}:{onCameraModeChange?:(value:boolean)=>void}={}){const [items,setItems]=useState<CollateralItem[]>([]),[basketRequest,setBasketRequest]=useState(0);return <><button onClick={()=>setBasketRequest(value=>value+1)}>申込リストを確認</button><ApplicationScreen basketRequest={basketRequest} active ready error="" items={items} onChange={setItems} onApplied={async()=>{}} onCameraModeChange={onCameraModeChange}/></>}
afterEach(()=>{cleanup();vi.resetAllMocks()})
function responses(){api.mockImplementation(async(path,options)=>path==='/card-image'?{cards:[card],hints:{name:card.name,cardNumber:card.cardNumber},page:1,hasMore:false,partial:false}:options.body.action==='quote_bundle'?{estimate:{amountJpy:options.body.items.every((item:CollateralItem)=>item.grade==='PSA10')?100000:null,calculatedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+300000).toISOString(),reason:'個別査定が必要です。',lines:options.body.items.map((item:CollateralItem)=>({id:item.id,name:item.name,quantity:item.quantity,amountJpy:item.grade==='PSA10'?100000:null,reason:'確認が必要です。'}))}}:{cards:[card],page:1,hasMore:false,partial:false})}
describe('camera-first lending application',()=>{
 it('opens the selected guest card after sign-in and refreshes its price without another discovery',async()=>{
  responses();const consume=vi.fn()
  render(<ApplicationScreen active ready guestCard={{...card,kind:'external'}} consumeGuestCard={consume} items={[]} error="" onChange={vi.fn()} onApplied={async()=>{}}/>)
  expect(screen.queryByText('撮影して検索')).toBeNull()
  expect(consume).toHaveBeenCalledOnce()
  expect(await screen.findByText('参考額 100000',{}, {timeout:3000})).toBeTruthy()
  expect(api).toHaveBeenCalledTimes(1)
  expect(api.mock.calls[0][1].body.action).toBe('quote_bundle')
 })
 it('submits a manual query immediately without repeating it or showing photo controls in results',async()=>{
  responses();render(<Harness/>);fireEvent.click(screen.getByText('手動で検索'))
  fireEvent.change(screen.getByLabelText('カード名・型番で検索'),{target:{value:'ピカチュウ'}})
  fireEvent.click(screen.getByRole('button',{name:'検索する'}))
  expect(api).toHaveBeenCalledTimes(1)
  await screen.findByRole('button',{name:'ピカチュウ 132/106 を確認'})
  expect(screen.queryByText('画像をアップロード')).toBeNull()
  expect(screen.queryByText('撮影して探す')).toBeNull()
  expect(screen.queryByText(/OpenAI/)).toBeNull()
  expect(screen.queryByLabelText('個別査定を依頼するカード名')).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'見つからないカードを個別査定へ'}))
  expect(screen.getByLabelText('個別査定を依頼するカード名')).toBeTruthy()
  await new Promise(resolve=>setTimeout(resolve,850))
  expect(api).toHaveBeenCalledTimes(1)
  fireEvent.change(screen.getByLabelText('カード名・型番で検索'),{target:{value:''}})
  expect(screen.getByText('画像をアップロード')).toBeTruthy()
 })
 it('leaves full-screen mode when opening search or the empty basket',()=>{const mode=vi.fn();render(<Harness onCameraModeChange={mode}/>);expect(mode).toHaveBeenLastCalledWith(true);fireEvent.click(screen.getByText('申込リストを確認'));expect(mode).toHaveBeenLastCalledWith(false);expect(screen.getByText('カードがまだ追加されていません。')).toBeTruthy();expect(screen.queryByLabelText('融資希望額（円・任意）')).toBeNull();expect(screen.queryByText('申請する')).toBeNull();fireEvent.click(screen.getByText('カードを追加'));expect(mode).toHaveBeenLastCalledWith(true);fireEvent.click(screen.getByText('手動で検索'));expect(mode).toHaveBeenLastCalledWith(false)})
 it('uploads an existing image from manual search and does nothing when selection is cancelled',async()=>{
  responses();pickImage.mockResolvedValueOnce({canceled:true,assets:null}).mockResolvedValueOnce({canceled:false,assets:[{uri:'file:///existing-card.jpg'}]});render(<Harness/>);fireEvent.click(screen.getByText('手動で検索'))
  fireEvent.click(screen.getByText('画像をアップロード'));await waitFor(()=>expect(pickImage).toHaveBeenCalledTimes(1));await screen.findByText('画像をアップロード');expect(api).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('画像をアップロード'));fireEvent.click(await screen.findByText('同意して画像を検索'));expect(await screen.findByRole('button',{name:'ピカチュウ 132/106 を確認'})).toBeTruthy();expect(api.mock.calls.filter(([path])=>path==='/card-image')).toHaveLength(1)
 })
 it('keeps the image on device if the user switches to manual search without consent',async()=>{
  responses();render(<Harness/>);fireEvent.click(screen.getByText('撮影して検索'))
  fireEvent.click(await screen.findByText('送信せず手動で検索'))
  expect(screen.getByLabelText('カード名・型番で検索')).toBeTruthy()
  expect(api).not.toHaveBeenCalled()
 })
 it('moves from one photo request to a PSA10-only quote, added list and checkout',async()=>{
  responses();render(<Harness/>);fireEvent.click(screen.getByText('撮影して検索'))
  expect(api).not.toHaveBeenCalled();fireEvent.click(await screen.findByText('同意して画像を検索'))
  await screen.findByRole('button',{name:'ピカチュウ 132/106 を確認'});expect(screen.queryByText('撮り直す')).toBeNull();expect(screen.queryByText(/読み取り：/)).toBeNull();expect(screen.queryByText('撮影したカードの候補')).toBeNull();expect(screen.queryByText('このカードを確認')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'ピカチュウ 132/106 を確認'}));expect(screen.getByText('融資対象はPSA10のカードに限ります。')).toBeTruthy()
  await screen.findByText('参考額 100000',{}, {timeout:2500})
  expect(screen.queryByRole('button',{name:'未鑑定'})).toBeNull()
  await waitFor(()=>expect(api.mock.calls.some(([,options])=>options.body?.action==='quote_bundle'&&options.body.items[0].grade==='PSA10')).toBe(true),{timeout:2500})
  fireEvent.click(screen.getByText('申込に追加'));expect(screen.getByText('ピカチュウを申請に追加しました。')).toBeTruthy();expect(screen.getByText('現在の融資申込カード')).toBeTruthy();expect(screen.queryByText('1種類・1枚')).toBeNull();expect(screen.getByRole('img')).toBeTruthy();expect(screen.getByRole('button',{name:'ピカチュウを申込から削除'}).textContent).toBe('')
  fireEvent.click(screen.getByText('続けて登録'));expect(screen.getByText('撮影して検索')).toBeTruthy();expect(screen.getByText('申込リストを確認')).toBeTruthy()
  fireEvent.click(screen.getByText('申込リストを確認'));expect(screen.getByLabelText('融資希望額（円・任意）')).toBeTruthy();expect(screen.getByText('申請する').hasAttribute('disabled')).toBe(true);expect(screen.queryByText('まとめて申込')).toBeNull()
  expect(api.mock.calls.filter(([path])=>path==='/card-image')).toHaveLength(1)
 })
 it('debounces keyword edits and shares the same detail and add flow without an image request',async()=>{
  responses();render(<Harness/>);fireEvent.click(screen.getByText('手動で検索'));const input=screen.getByLabelText('カード名・型番で検索')
  fireEvent.change(input,{target:{value:'13'}});fireEvent.change(input,{target:{value:'132/106'}})
  fireEvent.click(await screen.findByRole('button',{name:'ピカチュウ 132/106 を確認'},{timeout:2500}))
  expect(api.mock.calls.filter(([,options])=>options.body?.action==='discover')).toHaveLength(1)
  expect(api.mock.calls[0][1].body.query).toBe('132/106');fireEvent.click(screen.getByText('申込に追加'));expect(screen.getByText('ピカチュウを申請に追加しました。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'ピカチュウを申込から削除'}));expect(screen.getByText('カードがまだ追加されていません。')).toBeTruthy();expect(screen.queryByRole('button',{name:'申請する'})).toBeNull();expect(screen.getByText('カードを追加')).toBeTruthy()
  expect(api.mock.calls.some(([path])=>path==='/card-image')).toBe(false)
 })
})
