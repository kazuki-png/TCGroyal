export const LOAN_STATUS_LABELS = {
  submitted: '到着待ち', received: '受領・検品完了', offered: '条件の確認待ち', accepted: '出金待ち',
  active: '契約中', repayment_pending: '入金確認待ち', return_pending: '返却待ち',
  returned: '返却済み', forfeited: '質流れ', rejected: '見送り', cancelled: 'キャンセル',
} as const
export type LoanStatus = keyof typeof LOAN_STATUS_LABELS
export type LoanCommand = 'receive_exception' | 'return_excluded' | 'receive' | 'offer' | 'accept' | 'fund' | 'cancel' | 'reject'
  | 'report_repayment' | 'reject_repayment' | 'confirm_repayment' | 'return' | 'request_extension'
  | 'request_additional' | 'extend' | 'reject_request' | 'forfeit'
export interface WorkflowLoan {
  exception_return?:{
    retained:import('./collateral-types').CollateralItem[];
    excluded:{name:string;quantity:number;certificationNumbers:string[]}[];
    reference?:string;returnedAt?:string;cashOnDelivery?:boolean;
  }|null;
  received_at?: string | null; inspected_at?: string | null;
  collateral_items?:import('./collateral-types').CollateralItem[];
  collateral_inspection?:import('./collateral-types').CollateralInspection[];
  bank_payment_report?:{transferName:string;transferDate:string;reportedAt:string}|null;interest_paid_months?:number;term_months_total?:number;
  id: string; version: number; status: LoanStatus; cert_number: string | null; card_name: string
  card_number: string | null; requested_jpy: number; offered_jpy: number | null
  principal_jpy: number; monthly_rate_bps: number | null; due_at: string | null
  funded_at: string | null; created_at: string; evaluated_at: string; storage_location: string | null
  payoff_jpy: number; terms: { version: number; principalJpy: number; monthlyRateBps: number; termMonths: number; feesJpy: number; documentVersion: string;collateralItems?:import('./collateral-types').CollateralItem[] } | null
  terms_accepted_at: string | null
  events: { action: string; to_status: LoanStatus; version: number; created_at: string; reason?: string | null }[]
  ledger: { id: string; kind: string; amount_jpy: number; created_at: string }[]
  requests: { id: string; kind: 'extension' | 'additional'; amount_jpy: number; status: string; consent_terms: { transferName?:string;transferDate?:string;reportedAt?:string;ruleVersion?:string;oldDueAt?: string; newDueAt?: string; requiresNewAssessment?: boolean; requiresNewAgreement?: boolean } }[]
}
export interface WorkflowState {
  transactions?:import('./transactions').LendingTransaction[]
  supportCases?:import('./support-case-types').SupportCase[]
  transactionsUnavailable?:boolean
  outstandingJpy: number; loanCount: number
  role: 'customer' | 'admin'; demo: boolean; marketFixture: boolean; identityVerified: boolean
  cards: { public_uid: string; name: string; card_number: string | null; productId: string }[]
  loans: WorkflowLoan[]
}
