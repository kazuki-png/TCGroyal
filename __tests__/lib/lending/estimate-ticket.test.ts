// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
import {issueEstimateTicket,readEstimateTicket} from '@/lib/lending/estimate-ticket'
import type {CollateralItem} from '@/lib/lending/collateral-types'
import type {BundleEstimate} from '@/lib/lending/bundle-estimate-types'

const item:CollateralItem={id:'30000000-0000-4000-8000-000000000001',name:'カード',cardNumber:'SV 001/100',quantity:1,grade:'PSA10',condition:'',source:'snkrdunk',productId:'123',cardUid:null}
afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs()})
it('reuses an estimate only for the same customer, item inputs and validity window',()=>{
 vi.useFakeTimers()
 vi.stubEnv('LENDING_PREVIEW_SESSION_SECRET','test-only-session-quote-secret')
 const estimate:BundleEstimate={status:'reference',ruleVersion:'three-month-average-preview-v3',calculatedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),amountJpy:310000,lines:[],reason:''}
 const ticket=issueEstimateTicket('member',[item],estimate)!
 expect(readEstimateTicket('member',[item],ticket)).toEqual(estimate)
 expect(readEstimateTicket('someone-else',[item],ticket)).toBeNull()
 expect(readEstimateTicket('member',[{...item,quantity:2}],ticket)).toBeNull()
 expect(readEstimateTicket('member',[{...item,productId:'999'}],ticket)).toBeNull()
 expect(readEstimateTicket('member',[item],'A'+ticket.slice(1))).toBeNull()
 expect(issueEstimateTicket('member',[item],{...estimate,temporarilyUnavailable:true})).toBeUndefined()
 vi.advanceTimersByTime(60000)
 expect(readEstimateTicket('member',[item],ticket)).toBeNull()
})
