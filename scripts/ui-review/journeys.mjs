import assert from 'node:assert/strict'

// Keys double as stable review identifiers. Keep them when changing UI copy.
const pages = {profile:'プロフィール・登録情報',identity:'本人確認書類',summary:'融資・返済状況',history:'査定履歴',email:'メールアドレスの変更',password:'パスワードの変更',notifications:'通知設定',terms:'利用規約',privacy:'プライバシーポリシー',support:'お問い合わせ',delete:'退会・アカウント削除'}
export const journeys = {
  async guest({tab,tap,field,shot,button,page}){
    const group='はじめての方'
    const list=button('申込リストを確認')
    assert.equal(await list.innerText(),'')
    const viewport=page.viewportSize()
    for(const width of [320,360,viewport.width]){
      await page.setViewportSize({...viewport,width})
      await page.waitForFunction(()=> {
        const title=document.querySelector('h1,h2,[role="heading"]')
        const actions=document.querySelector('[aria-label="申込リストを確認"]')
        return title && title.scrollWidth<=title.clientWidth+1 &&
          actions && actions.getBoundingClientRect().right<=innerWidth
      })
    }
    await shot('welcome','ホーム・未ログイン',group)
    await tab('申し込み')
    await shot('trial','お試し査定',group)
    await field('カード名・型番','ピカチュウ')
    await tap('検索する')
    await button(/マリオ.*参考額/).waitFor()
    await shot('trial-results','お試し検索結果',group)
    await tap(/マリオ.*参考額/)
    await shot('trial-value','お試し参考額',group)
    await tab('お知らせ')
    await shot('guest-inbox','お知らせ・未ログイン',group)
    await tab('取引状況')
    await shot('guest-loans','取引状況・未ログイン',group)
    await tap('個別見積もりを相談')
    await shot('guest-consult','個別見積もりの相談',group)
    await tap(/テスト環境の設定/)
    await shot('connection','テスト接続・未ログイン','テスト環境')
  },
  async auth({tab,tap,field,shot,wait,go,fixture,button}){
    const group='会員登録・ログイン'
    await tab('マイページ')
    assert.equal(await button('個別見積もりを相談').count(),0)
    await shot('login','ログイン',group)
    await tap('新規会員登録')
    await shot('signup','新規会員登録',group)
    await field('メールアドレス','demo@example.invalid')
    await field('パスワード（8文字以上）','review-only')
    await field('パスワード（確認）','review-only')
    await tap('確認メールを送信')
    await wait('メールをご確認ください')
    await shot('sent','確認メール送信後',group)
    await go('#type=signup&access_token=fixture')
    await wait(/メールアドレスの確認が完了/)
    await shot('confirmed','メール確認完了',group)
    await go('#error=expired')
    await wait(/確認リンクが無効/)
    await shot('expired','リンクの期限切れ',group)
    assert.equal(await button('申し込みを始める').count(),0)
    await tap('会員登録へ')
    await button('確認メールを送信').waitFor()
    await go()
    await tab('マイページ')
    await tap('パスワードを忘れた方')
    await shot('reset','再設定メールの依頼',group)
    await field('メールアドレス','demo@example.invalid')
    await tap('再設定メールを送信')
    await wait(/再設定メールが届きます/)
    await shot('reset-sent','再設定メール送信後',group)
    await go('?code=test-only')
    await wait('新しいパスワードを設定')
    await shot('new-password','新しいパスワード',group)
    await go()
    await tab('マイページ')
    fixture.mfa=true
    await field('メールアドレス','demo@example.invalid')
    await field('パスワード','review-only')
    await tap('ログイン')
    await wait('多要素認証')
    await shot('mfa','多要素認証',group)
  },
  async home({shot,tap,tab,wait}){
    const group='ホーム・お知らせ'
    await wait('次の返済期限')
    await wait('返済手続きを確認')
    await shot('home','ホーム・借入あり',group)
    await tap(/内訳を見る/)
    await shot('balance','借入の内訳',group)
    await tab('お知らせ')
    await shot('inbox','お知らせ一覧',group)
    await tap('未読のみ表示')
    await shot('unread','未読のみ',group)
    await tap('すべて既読にする')
    await shot('read','未読なし',group)
    await tab('ホーム')
    await tap(/テスト環境の設定/)
    await shot('diagnostics','テスト環境・接続診断','テスト環境')
    await tap('接続を診断する')
    await shot('diagnostics-result','接続診断の結果','テスト環境')
  },
  async empty({shot,tap,tab,page,wait,button}){
    const group='利用開始時'
    await shot('start','ホーム・借入なし',group)
    await tap(/内訳を見る/)
    await shot('empty-balance','借入の内訳・空',group)
    await tab('取引状況')
    await shot('empty-loans','取引なし',group)
    await tab('お知らせ')
    await shot('empty-inbox','初回のお知らせ',group)
    await tab('マイページ')
    await tap('本人確認書類')
    await shot('unverified','本人確認前',group)
    const choosing=page.waitForEvent('filechooser')
    await tap('写真から選択する')
    await (await choosing).setFiles('mobile/assets/site-logo.png')
    await wait('この書類を送信する')
    await shot('document','本人確認書類の送信前',group)
    await tap('前の画面に戻る')
    await tap('申込リストを確認')
    await button('カードを追加').waitFor()
    assert.equal(await button('申請する').count(),0)
    assert.equal(await page.getByLabel('融資希望額（円・任意）').count(),0)
    await shot('empty-cart','申込リスト・空',group)
  },
  async apply({page,shot,tab,tap,field,button,wait,pause}){
    const group='申し込み'
    await tab('申し込み')
    await button('手動で検索').waitFor()
    await shot('camera','カードの撮影',group)
    await tap('手動で検索')
    await shot('search','手動検索',group)
    await field('カード名・型番で検索','該当なし')
    await tap('検索する')
    await wait(/候補がありません/)
    await shot('no-results','候補なし・個別査定',group)
    await field('カード名・型番で検索','ピカチュウ')
    await button(/マリオ.*を確認/).waitFor()
    assert.equal(await button('画像をアップロード').count(),0)
    assert.equal(await button('撮影して探す').count(),0)
    await button('検索する').waitFor()
    await shot('results','検索結果',group)
    await tap(/マリオ.*を確認/)
    await pause(900)
    await wait('融資可能額')
    await wait('評価額')
    await shot('card','カードの選択・参考額',group)
    await tap(/マリオ.*を拡大表示/)
    await shot('card-photo','選択したカードの拡大',group)
    await tap('拡大画像を閉じる')
    await tap('申込に追加')
    await button('申請する').waitFor()
    await pause(900)
    assert.equal(await button('申込リストを確認').innerText(),'1')
    await shot('cart','申込リスト',group)
    await tap(/を拡大表示/)
    await shot('edit','カードの詳細・編集',group)
    await tap('閉じる')
    await tap('相談内容を追加（任意）')
    await field('融資希望額（円・任意）','200000')
    await shot('amount-error','融資希望額の上限超過',group)
    await field('融資希望額（円・任意）','100000')
    await page.getByLabel(/すべてPSA10/).first().click()
    await shot('consent','同意と申請',group)
    await tap('申請する')
    await wait('査定依頼を受け付けました')
    assert.equal(await button('申込リストを確認').innerText(),'')
    await shot('receipt','査定依頼の受付完了',group)
  },
  async photo({page,shot,tab,tap,button}){
    await tab('申し込み')
    const choosing=page.waitForEvent('filechooser')
    await tap('画像をアップロード')
    await (await choosing).setFiles('public/lp/images/banner_card02.png')
    await button('同意して画像を検索').waitFor()
    await shot('upload','画像送信の同意','申し込み')
    await tap('同意して画像を検索')
    await button(/マリオ.*を確認/).waitFor()
    await shot('matched','画像検索の候補','申し込み')
  },
  async loans({tab,tap,shot,loanNames,page,button,wait}){
    const group='取引状況'
    await tab('取引状況')
    await shot('transactions','取引一覧',group)
    assert.equal(await button(/契約 a0000008/).count(),0)
    await button(/契約 a0000001/).waitFor()
    await tap('過去の借り入れも表示')
    await button(/契約 a0000008/).waitFor()
    await shot('completed','過去の借り入れを含む取引一覧',group)
    await tap(/^契約 a0000008/)
    await tap('前の画面に戻る')
    await tap('進行中のみ表示')
    assert.equal(await button(/契約 a0000008/).count(),0)
    for(const [i,[status,label]] of Object.entries(loanNames).entries()){
      await tab('マイページ')
      await tap('融資・返済状況')
      if(['returned','forfeited','rejected','cancelled'].includes(status))await tap('過去の借り入れも表示')
      await tap(new RegExp('^契約 a'+String(i).padStart(7,'0')))
      if(status==='forfeited'){
        await wait('借入額')
        await wait('¥100,000')
        assert.doesNotMatch(await page.locator('body').innerText(),/個別見積もり|申込希望額|返済必要額|130,000/)
      }
      await shot('loan-'+status,label,'契約・返却')
      if(status==='active'){
        for(const [id,name] of Object.entries({terms:'契約条件を見る',repay:'返済する',extend:'期限の延長を確認',extra:'追加借入を相談',timeline:'手続き履歴を見る'})){
          await tap(name)
          if(['repay','extend'].includes(id))await page.getByText(/106,000|6,000/).first().waitFor()
          await shot(id,name,'返済・手続き')
          if(id==='repay'){
            await tap('振込日を選択 2026-12-22')
            await shot('transfer-date','振込日の選択','返済・手続き')
            await tap('2026-12-21')
            await button('振込日を選択 2026-12-21').waitFor()
          }
          if(id==='extend')await wait('元本の返済は含みません。')
          await tap('取引詳細に戻る')
        }
      }
      if(status==='received'){
        await tap('申込をキャンセル・返却を依頼')
        await shot('cancel','キャンセルと返却依頼','契約・返却')
      }
      if(status==='offered'){
        await tap('融資条件を確認する')
        await wait('満期返済予定額')
        await wait('融資実行日から3か月')
        await shot('accept','融資条件への同意','契約・返却')
      }
    }
  },
  async cases({tab,tap,shot,caseNames,page,wait,fixture,button}){
    for(const [i,[status,label]] of Object.entries(caseNames).entries()){
      await tab('マイページ')
      await tap('融資・返済状況')
      if(['declined','cancelled'].includes(status))await tap('過去の借り入れも表示')
      await tap(new RegExp('^TR-DEMO0000000'+i))
      assert.equal(await button('査定の状況を更新').count(),0)
      if(status==='information_required'){
        await wait('ケース裏面の写真をお送りください。')
        await tap('前の画面に戻る')
        await tap(new RegExp('^TR-DEMO0000000'+i))
      }
      await shot('case-'+status,label,'査定・見積もり')
      if(status==='offered'){
        await tap('店頭')
        await shot('store','店頭での預け入れ','査定・見積もり')
        // The detail must follow a refreshed workflow, even without leaving the screen.
        const offer=fixture.workflow.supportCases[i]
        offer.offer_jpy=120000
        offer.version++
        const client=await page.context().newCDPSession(page)
        const touch=(type,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:165,y}]:[]})
        await touch('touchStart',152)
        for(const y of [168,184,202,220,250,272])await touch('touchMove',y)
        await touch('touchEnd')
        await client.detach()
        await wait('¥120,000')
      }
    }
  },
  async special({tab,shot,tap,fixture,page,wait,pause,field}){
    const loan=fixture.workflow.loans[0]
    const [card,excluded]=loan.collateral_items
    loan.exception_return={retained:[card],excluded:[excluded],cashOnDelivery:true}
    loan.requests=[{id:'demo',status:'pending',kind:'extension',amount_jpy:6000,consent_terms:{}}]
    await tab('お知らせ')
    await tab('マイページ')
    await tap('融資・返済状況')
    await tap(/^契約 a0000000/)
    await wait(/対象外カードを着払いで返送します/)
    await shot('excluded','対象外カードの返送・延長確認中','契約・返却')
    await tap(/マリオ.*拡大表示/)
    await shot('collateral','担保カードの拡大','契約・返却')
    await tap('閉じる')
    await tap('返済手続きを確認')
    await shot('payment-wait','入金の確認中','返済・手続き')
    await tab('申し込み')
    await tap('手動で検索')
    await page.getByLabel('個別査定を依頼するカード名').first().fill('ピカチュウ プロモ')
    await tap('個別査定のカードを申込に追加')
    await pause(900)
    await shot('manual','個別査定の申込リスト','申し込み')
    await tap('続けて登録')
    await tap('手動で検索')
    await field('カード名・型番で検索','リーリエ')
    await tap(/リーリエ.*を確認/)
    await tap('申込に追加')
    await pause(900)
    await shot('mixed','複数枚・個別査定あり','申し込み')
  },
  async denied({tab,shot,tap,button}){
    await tab('申し込み')
    await button('手動で検索').waitFor()
    await button(/カメラを許可|設定を開く/).waitFor()
    await shot('camera-denied','カメラの権限なし','申し込み')
    await tap('撮影画面を閉じる')
  },
  async web({page,shot}){
    for(const [slug,label] of Object.entries({test:'テスト版の入口',about:'サービス概要',terms:'申込時の利用規約',privacy:'申込時のプライバシーポリシー'})){
      await page.goto(new URL('/lending/'+slug,page.url()).href)
      await page.locator('h1').first().waitFor()
      await shot('web-'+slug,label,'案内ページ')
    }
  },
  async account({tab,shot,tap,page,button,wait}){
    await tab('マイページ')
    await shot('mypage','マイページ','マイページ')
    for(const [id,title] of Object.entries(pages)){
      if(['summary','history'].includes(id))continue // Both open the transaction list.
      if(id==='terms'){
        const opened=page.context().waitForEvent('page')
        await tap(title)
        const document=await opened
        await document.locator('h1').first().waitFor()
        assert.equal(new URL(document.url()).pathname,'/lending/terms')
        await shot('account-terms',title,'マイページ',document)
        await document.close()
        continue
      }
      await tap(title)
      if(id==='identity'){
        await wait('確認済み')
        assert.equal(await button('写真から選択する').count(),0)
        assert.equal(await button('書類を撮影する').count(),0)
      }
      await shot('account-'+id,title,'マイページ')
      if(id==='profile'){
        await tap('個人情報を編集')
        await shot('profile-edit','登録情報の編集','マイページ')
        await tap('編集をキャンセル')
      }
      await tap('前の画面に戻る')
    }
  }
}
