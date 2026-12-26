import type {ReactNode} from 'react'
import {afterEach,it,expect,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
vi.mock('../../../mobile/node_modules/react/index.js',()=>vi.importActual('react'))
vi.mock('../../../mobile/node_modules/react-native/index.js',()=>({
 View:({children}:{children:ReactNode})=><div>{children}</div>,
 Text:({children}:{children:ReactNode})=><span>{children}</span>,
}))
vi.mock('../../../mobile/src/ui',()=>({
 ui:{},yen:(value:number)=>String(value),date:()=>'',Button:({title,disabled}:{title:string;disabled:boolean})=><button disabled={disabled}>{title}</button>,
 Field:({value}:{value:string})=><input aria-label="amount" readOnly value={value}/>,
 RoyalSwitch:({onValueChange}:{onValueChange:(value:boolean)=>void})=><input type="checkbox" onChange={event=>onValueChange(event.target.checked)}/>
}))
vi.mock('../../../mobile/node_modules/expo-clipboard/build/Clipboard.js',()=>({}))
vi.mock('../../../mobile/node_modules/expo-crypto/build/Crypto.js',()=>({randomUUID:()=>crypto.randomUUID()}))
vi.mock('../../../mobile/src/screens/ConsentLinks',()=>({ConsentLinks:()=>null}))
vi.mock('../../../mobile/src/screens/CollateralLines',()=>({CollateralLines:()=>null}))
vi.mock('../../../mobile/src/use-app-back',()=>({useAppBack:()=>{}}))
const api=vi.hoisted(()=>vi.fn())
vi.mock('../../../mobile/src/api',()=>({lendingApi:api}))
import type {SupportCase} from '@/lib/lending/support-case-types'
import {SupportCasesScreen} from '../../../mobile/src/screens/SupportCasesScreen'
afterEach(cleanup)
it.each([
 [99999,null,90000,true],
 [100000,null,100000,false],
 [315522,null,310000,false],
 [315522,200000,200000,false],
] as const)('chooses a whole 10,000 yen increment for offer %i and request %s',async(offer,requested,expected,disabled)=>{
 const item={id:'case',version:1,status:'offered',offer_jpy:offer,requested_jpy:requested,offer_expires_at:new Date(Date.now()+86400000).toISOString()} as SupportCase
 render(<SupportCasesScreen item={item} onChanged={async()=>{}}/>)
 expect(await screen.findByLabelText('amount')).toHaveValue(String(expected))
 fireEvent.click(screen.getByRole('checkbox'))
 expect((screen.getByText('この見積もりで申し込む') as HTMLButtonElement).disabled).toBe(disabled)
})
