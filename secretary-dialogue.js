// ==========================================================================
// 秘書セリフ・詳細解説・状況別アドバイス定義（secretary-dialogue.js）
// 3名の秘書（polite: C. Bennett / active: E. Silva / calm: A. Miles）に対応
// ==========================================================================

const SecretaryDialogue = (() => {
  function getTone(sec) {
 const t = sec && sec.tone ? String(sec.tone) : 'polite';
 if (t === 'active' || t === 'calm' || t === 'polite') return t;
 return 'polite';
  }

  function pickByTone(sec, map) {
    const tone = getTone(sec);
    return map[tone] || map.polite || map.active || map.calm;
  }

  function tryPickJsonPages(jsonKey, vars, sec) {
    if (
 typeof DialogueStore !== 'undefined' &&
      DialogueStore &&
 typeof DialogueStore.hasPack === 'function' &&
 DialogueStore.hasPack('secretary') &&
 typeof DialogueStore.getEntry === 'function' &&
 DialogueStore.getEntry('secretary', jsonKey)
    ) {
 const pages = DialogueStore.pickPages('secretary', jsonKey, vars, { tone: getTone(sec) });
      if (Array.isArray(pages) && pages.length > 0) {
        return { pages };
      }
    }
    return null;
  }

  function tryPickJsonText(jsonKey, vars, sec) {
    const res = tryPickJsonPages(jsonKey, vars, sec);
    return res && res.pages && res.pages.length > 0 ? res.pages[0] : null;
  }

  function getEventDialogue(eventKey, ctx = {}, sec = null) {
 const secName = (sec && sec.name) || 'C. Bennett';
 const clubName = ctx.clubName || '当クラブ';
 const deadlineLabel = ctx.deadlineLabel || '8/31';

    switch (eventKey) {
      case 'tab_tour_prompt': {
        const jsonHit = tryPickJsonPages('tab_tour_prompt', { secName, clubName }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [`GM、${clubName} へようこそ！担当秘書の ${secName} です！監督やコーチを選ぶ前に、5つの画面をサクッと案内しましょうか？`],
            calm: [`GM、${clubName} 担当秘書の ${secName} です。指導陣の選任へ移る前に、5つの画面の構成を簡潔にご案内しますか。`],
            polite: [`GM、${clubName} へようこそ。担当秘書の ${secName} でございます。指導陣の選任へ進む前に、5つの画面の役割を軽くご案内いたしましょうか。`]
          })
        };
      }

      case 'intro_new_manager': {
        const mgrName = ctx.mgrName || '新監督';
        return {
          pages: pickByTone(sec, {
            active: [`GM、さっそく新監督の ${mgrName} さんがいらっしゃっています！まずは直接ご挨拶を済ませましょう！`],
            calm: [`GM、新監督の ${mgrName} 氏が到着しております。執務室へご案内しますので、まず顔合わせをお願いします。`],
            polite: [`GM、ただいま新監督の ${mgrName} 氏をお通ししております。まずは直接ご挨拶をお済ませくださいませ。`]
          })
        };
      }

      case 'intro_club_captain': {
        const captainName = ctx.captainName || '主将';
        return {
          pages: pickByTone(sec, {
            active: [`続いて、ロッカールームをまとめるキャプテンの ${captainName} 選手が待っていますよ！選手側の声も直接聞いてみましょう！`],
            calm: [`続けて、主将の ${captainName} 選手をご案内します。現場の空気を把握するためにも、初動の認識を揃えておきましょう。`],
            polite: [`続きまして、チームをまとめるキャプテンの ${captainName} 選手がお待ちでございます。新体制に向けた現場の声もお聞きくださいませ。`]
          })
        };
      }

 case 'onboarding': {
 const secRole = ctx.secRole || (sec && sec.roleLabel) || 'チーフセクレタリー';
 const secSpecialty = ctx.secSpecialty || (sec && sec.specialty) || '財務・日程管理';
 const jsonHit = tryPickJsonPages('onboarding', { secName, secRole, secSpecialty, clubName, deadlineLabel }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、改めまして ${clubName} へのご着任おめでとうございます！今日から担当秘書を務める${secRole}の ${secName} です。${secSpecialty}が得意分野で、現場や市場の動きもリアルタイムでお届けしていきますね！`,
 `まずはクラブ運営の流れを一通りご案内します！基本はホーム画面で日程を進めながら、スカッド管理・移籍補強・財務調整・施設運営を進めていく形になります。開幕前に押さえるべき最優先タスクは、指導陣の招聘、${deadlineLabel} 締切のスポンサー契約、興行計画の確定の3つです！`,
 `ちなみに新体制スタートにあたって前の監督・コーチ陣は全員退任していて、今はすべて空席になっています。監督1人だけでなく、オフェンス・ディフェンス・GK・フィジカルの4部門それぞれにコーチを1人ずつ、合計4人のコーチも設定する必要があるので、まずは「クラブ ＞ 監督・指導陣」タブで監督とコーチ4人を招聘してみましょう！`
            ],
            calm: [
 `GM、${clubName} 担当秘書を拝命しました${secRole}の ${secName} です。${secSpecialty}を軸に、理事会との調整や中長期のクラブ運営を的確に補佐してまいります。`,
 `初動にあたり、運営の全体像を簡潔に整理しました。ホーム画面から日程を進行し、下部メニュー各タブでスカッド・移籍・財務・施設を統括します。開幕前に処理すべき基盤項目は、指導陣の招聘、${deadlineLabel} 締切のスポンサー契約、そして今季の興行計画の確定の3点です。`,
 `新体制への移行に伴い、前指導陣は全員退任しており現在は空席です。日程進行の前提として、監督1名に加え、オフェンス・ディフェンス・GK・フィジカルの4部門それぞれに1名ずつ、計4名のコーチも設定する必要があります。まずは「クラブ ＞ 監督・指導陣」タブで監督とコーチ4名を招聘してみましょう。`
            ],
            polite: [
 `GM、${clubName} へのご着任、誠におめでとうございます。本日より担当秘書を務めさせていただきます、${secRole}の ${secName} でございます。主に${secSpecialty}を軸に、日々のスケジュール進行や重要報告、財務面の調整まで責任を持ってお支えいたします。`,
 `執務の全体像をご案内申し上げます。開幕に向けて整えるべき基盤は、監督・コーチ陣の招聘、${deadlineLabel} 締切のスポンサー契約、そしてスタジアム・チケット・グッズの興行計画の3点でございます。日々の重要タスクは「ホーム」にまとまり、編成や予算は下部メニューの各タブからいつでもご確認いただけます。`,
 `新体制の発足に伴い、前指導陣は全員退任しており現在は空席となっております。日程を進めるには、監督1名に加えて、オフェンス・ディフェンス・GK・フィジカルの4部門すべてにコーチを1名ずつ、計4名も設定していただく必要がございます。まずは「クラブ ＞ 監督・指導陣」タブで監督1名とコーチ4名を招聘してみましょう。`
            ]
          })
        };
      }

 case 'secretary_contract_renewal': {
        const season = ctx.season || 2;
        const formatSeasonLabelText = (s) => (typeof formatSeasonSlash === 'function' ? formatSeasonSlash(s) : `${2025 + (Number(s) || 1)}/${String((2026 + (Number(s) || 1)) % 100).padStart(2, '0')}`);
        const seasonLabel = formatSeasonLabelText(season);
 const jsonHit = tryPickJsonPages('secretary_contract_renewal', { secName, clubName, season: seasonLabel }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、いよいよ ${formatSeasonLabelText(season)} のスタートですね！本題に入る前に1つだけ、私との1年契約が満了を迎えています。`,
 `今季も引き続き ${clubName} の担当秘書としてタッグを組んでいただけますか？別の秘書にお願いしたい場合も費用は一切かかりませんので、遠慮なくお選びくださいね！`
            ],
            calm: [
 `GM、${formatSeasonLabelText(season)} の開始にあたり1点ご確認があります。私との1年契約が満了を迎えました。`,
 `今季も引き続き担当秘書として契約を延長するか、別の秘書へ交代するかをご判断ください。なお、契約延長・交代ともに費用は発生しません。`
            ],
            polite: [
 `GM、${formatSeasonLabelText(season)} の幕開けでございますね。開幕のご報告の前に、私との1年契約が満了を迎えましたことをお伝え申し上げます。`,
 `今季も引き続き ${clubName} の担当秘書としてお支えさせていただいてもよろしいでしょうか。新たな体制のために別の秘書をお選びいただくことも可能で、費用は一切発生いたしません。`
            ]
          })
        };
      }

 case 'club_opening': {
        const isFirst = Boolean(ctx.isFirstCareer);
        const season = ctx.season || 1;
        const formatSeasonLabelText = (s) => (typeof formatSeasonSlash === 'function' ? formatSeasonSlash(s) : `${2025 + (Number(s) || 1)}/${String((2026 + (Number(s) || 1)) % 100).padStart(2, '0')}`);
 const mgrName = ctx.mgrName || '新監督';
 const wishPos = ctx.wishPosText || '戦力全体のバランス';
        const hasPendingSp = Boolean(ctx.hasPendingSponsors);
        const spClause = hasPendingSp
 ? `未契約のスポンサー枠は${deadlineLabel} の期限までにご締結をお忘れなく。`
 : '補強予算やスケジュールを見ながら計画的に動かしましょう。';
        const p2PoliteSp = hasPendingSp
 ? `なお、未契約のスポンサー枠が残っておりますので、${deadlineLabel} の期限までにお手続きいただけますと安心でございます。`
 : '各ポジションの選手層をご確認のうえ、目標順位の達成へ向けて動き出しましょう。';
        const p2CalmSp = hasPendingSp
 ? `${deadlineLabel} 締切の未契約スポンサーの締結も計画的に進めましょう。`
 : '';
        const jsonHit = tryPickJsonPages(
 isFirst ? 'club_opening_first' : 'club_opening_season',
          {
            season: formatSeasonLabelText(season),
            mgrName,
            wishPosText: wishPos,
            spClause: pickByTone(sec, { active: spClause, calm: p2CalmSp, polite: p2PoliteSp })
          },
          sec
        );
        if (jsonHit) return jsonHit;

        return {
          pages: pickByTone(sec, {
            active: [
              isFirst
 ? `GM、${mgrName}監督のもと新体制がスタートしましたね！7月1日より夏の移籍市場が解禁され、監督からは「${wishPos}」の補強リクエストが届いています。`
 : `GM、${formatSeasonLabelText(season)} の開幕です！夏の移籍市場もオープンしています。${mgrName}監督の補強希望「${wishPos}」を軸にスカッドを強化していきましょう！`,
 `補強の際は現在資金だけでなく、今後の週給支払いを差し引いた「安全移籍予算」を意識するのがコツです。${spClause}`,
 `それと、開幕戦の前日までエンブレムと Home / Away ユニフォームを新しくデザインできますよ！新体制のスタートに合わせてお披露目するのも最高ですね！`
            ],
            calm: [
              isFirst
 ? `GM、${mgrName}監督との指導体制が発足しました。本日7月1日より夏の移籍市場が開幕しており、初期査定では「${wishPos}」の補強優先度が高い結果となっています。`
 : `GM、${formatSeasonLabelText(season)} の基準日を迎えました。目標順位の達成に向け、${mgrName}監督が求める「${wishPos}」の補強精査をおすすめします。`,
 `無理な移籍金や高騰した週給は3年累積収支のPSRを圧迫します。必ず安全移籍予算の範囲内で獲得をご検討ください。${hasPendingSp ? `${deadlineLabel} 締切の未契約スポンサーの締結も計画的に進めましょう。` : ''}`,
 `なお、リーグ開幕戦の前日まではクラブのエンブレムおよび Home / Away ユニフォームの改定が可能です。必要であればプレシーズン中にデザインを確定してください。`
            ],
            polite: [
              isFirst
 ? `GM、${mgrName}監督およびコーチ陣の選任が完了いたしました。本日より移籍市場も開いており、監督からは「${wishPos}」の補強要望が届いております。`
 : `GM、${formatSeasonLabelText(season)} が開幕いたしました。移籍市場も同時に開いておりますので、まずは${mgrName}監督の補強希望「${wishPos}」をご確認くださいませ。`,
 `選手獲得の際は、シーズン中の給与支払いを確保した「安全移籍予算」を目安にされると経営が安定いたします。${p2PoliteSp}`,
 `なお、リーグ開幕戦の前日までクラブのエンブレムおよび Home / Away ユニフォームの新調が可能でございます。ぜひご検討くださいませ。`
            ]
          })
        };
      }

 case 'winter_market_open': {
 const posLabel = ctx.posLabel || '補強ポイント';
 const jsonHit = tryPickJsonPages('winter_market_open', { posLabel }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `1月1日、冬の移籍ウィンドウが開幕しました！監督からは後半戦を戦い抜くための「${posLabel}」補強要望と推薦リストが届いています。`,
 `冬の市場は1月末までの1か月限定です。さらに1月からは、他クラブで契約残り1年を切った選手に「移籍金ゼロでの来季事前合意」を打診できるようになるので要チェックですよ！`
            ],
            calm: [
 `1月1日より冬の移籍市場が開幕しました。後半戦の過密日程と目標順位達成に向け、監督より「${posLabel}」に関する補強要請が提出されています。`,
 `市場は1月末で閉幕する短期戦です。また、契約残り1年以下の選手に対するボスマン移籍による来季の事前合意も解禁されていますので、中長期編成にもご活用ください。`
            ],
            polite: [
 `1月1日より冬の移籍ウィンドウが開幕いたしました。監督から後半戦へ向けた「${posLabel}」の補強要望書と推薦選手リストが届いております。`,
 `冬の市場は1月末までと期間が短くなっております。あわせて来季以降の移籍金ゼロ加入を狙える「事前合意」も解禁されておりますので、あわせてご検討くださいませ。`
            ]
          })
        };
      }

 case 'deadline_day': {
 const dateLabel = ctx.displayDate || '最終日';
 const jsonHit = tryPickJsonPages('deadline_day', { displayDate: dateLabel }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、本日 ${dateLabel} はいよいよ移籍市場の最終日・デッドラインデイです！ここからは10:00〜24:00まで1時間刻みで進行し、駆け込みオファーが飛び交います！`,
 `注意点として、相手と条件合意していても最終的な契約手続きを済ませないまま24:00を過ぎると無効になります。進行中の獲得・売却オファーを今すぐ最終確認しましょう！`
            ],
            calm: [
 `本日 ${dateLabel} をもって今ウィンドウの移籍市場が閉幕いたします。デッドラインデイは10:00から24:00まで1時間ごとの進行となります。`,
 `ウィンドウ閉幕と同時に、未締結の合意オファーや保留中の打診はすべて失効します。やり残しがないよう、進行中の交渉案件を事前に精査してください。`
            ],
            polite: [
 `GM、本日 ${dateLabel} をもって今ウィンドウの移籍市場が閉幕いたします。本日は10:00〜24:00まで1時間刻みで進行する特別な最終日でございます。`,
 `合意済みの獲得契約の締結漏れや、未回答の売却打診が残ったまま閉幕を迎えますと失効してしまいます。進行前に今一度、交渉案件をご確認くださいますようお願い申し上げます。`
            ]
          })
        };
      }

 case 'deadline_21h_warning': {
        const agreedN = Number(ctx.pendingAgreedCount || 0);
        const incomingN = Number(ctx.pendingIncomingCount || 0);
        const taskNote = (agreedN > 0 || incomingN > 0)
 ? `現在、締結待ちの合意案件が${agreedN}件、未回答の到着オファーが${incomingN}件残っています！`
 : `締結漏れやスカウトからの駆け込み獲得がないか、最後のチェックを済ませておきましょう！`;
 const jsonHit = tryPickJsonPages('deadline_21h_warning', { taskNote }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、21:00になりました！移籍市場の閉幕まで残りあと3時間です！ここからはラストスパートの駆け込み時間帯に入ります！`,
 `${taskNote} 24:00を過ぎると未締結案件はすべて白紙になりますのでご注意ください！`
            ],
            calm: [
 `時刻は21:00、移籍市場の閉幕まで残り3時間となりました。交渉テーブルの最終整理を行うべき時間帯です。`,
 `${taskNote} 期限の24:00を過ぎると進行中オファーはすべて失効します。`
            ],
            polite: [
 `GM、21:00を迎え、移籍市場の閉幕まで残すところあと3時間となりました。`,
 `${taskNote} 24:00の締切を迎えますと未完了の交渉は失効いたしますので、最終確認をお願いいたします。`
            ]
          })
        };
      }

 case 'deadline_closed': {
 const wLabel = ctx.windowLabel || '移籍市場';
        const inN = Number(ctx.signingsCount || 0);
        const outN = Number(ctx.departuresCount || 0);
 const jsonHit = tryPickJsonPages('deadline_closed', { windowLabel: wLabel, signingsCount: inN, departuresCount: outN }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `24:00を迎えました！これをもって今期の${wLabel}が正式に閉幕です！加入 ${inN}名、放出・退団 ${outN}名となりました。`,
 `補強ウィンドウの戦いは終了です。ここからは現在のスカッドを信じてピッチの結果に全力を注ぎましょう！`
            ],
            calm: [
 `24:00をもって今期の${wLabel}が閉幕しました。今ウィンドウの動静は加入 ${inN}名・放出退団 ${outN}名で確定となります。`,
 `登録スカッドが固まりましたので、次の移籍市場までは現有戦力のコンディション管理と戦術運用に集中してまいります。`
            ],
            polite: [
 `24:00を迎え、今期の${wLabel}が無事閉幕いたしました。今期間の収支移動は加入 ${inN}名・放出退団 ${outN}名でございます。`,
 `このメンバーで今後の公式戦を戦い抜くこととなります。引き続きクラブ運営のほどよろしくお願いいたします。`
            ]
          })
        };
      }

 case 'incoming_offer': {
 const buyer = ctx.buyerClubName || '他クラブ';
 const playerText = ctx.playerText || '所属選手';
 const feeText = ctx.feeText || '';
 const jsonHit = tryPickJsonPages('incoming_offer', { buyerClubName: buyer, playerText, feeClause: feeText ? ` ${feeText} ` : '' }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、${buyer} から当クラブの ${playerText} へ正式な買取オファー${feeText ? ` ${feeText} ` : ''}が届きました！回答期限は5日間です。`,
 `売却に踏み切れば移籍予算とPSR収支が大きく改善します。逆に引き止める場合、選手が好条件を意識して要求週給が上がる可能性もあるので、代役の有無を踏まえて判断しましょう。`
            ],
            calm: [
 `${buyer} より、当クラブ所属の ${playerText} に対して正式な獲得打診${feeText ? ` ${feeText} ` : ''}が入りました。回答期限は5日間です。`,
 `放出による資金確保は財務健全化と再投資に有効ですが、主力流出は戦力低下に直結します。また拒否時は選手の要求水準が上がる恐れがある点もご考慮ください。`
            ],
            polite: [
 `GM、${buyer} より当クラブの ${playerText} に対して正式な買取打診${feeText ? ` ${feeText} ` : ''}が届いております。ご回答の期限は5日間でございます。`,
 `売却益はクラブ資金やPSR基準に大きな余裕をもたらしますが、拒否された場合は選手が残留見返りとして昇給を求めるケースもございます。チーム構想と照らし合わせてご判断くださいませ。`
            ]
          })
        };
      }

 case 'incoming_loan_offer': {
        const buyer = ctx.buyerClubName || '他クラブ';
        const playerText = ctx.playerText || '所属選手';
        return {
          pages: pickByTone(sec, {
            active: [
              `GM、${buyer} からレンタル放出リストの ${playerText} へ1年間の期限付き移籍オファーが届きました！期間中の給与は相手クラブが100%負担してくれます。`,
              `実戦経験を積ませて成長を促しつつ週給も浮かせられる好条件です。チーム内の控え層と照らし合わせて承諾するか判断しましょう！`
            ],
            calm: [
              `${buyer} より、当クラブ所属の ${playerText} に対して1年間の期限付き移籍（給与100%先方負担）の打診が入りました。`,
              `出場機会の確保と週給圧縮を両立できる条件です。ポジションの層と怪我リスクを踏まえ、放出の是非をご判断ください。`
            ],
            polite: [
              `GM、${buyer} より ${playerText} に対する1年間の期限付き移籍（給与100%相手負担）の打診が届いております。`,
              `実戦での育成と人件費の軽減につながる条件でございます。スカッドの厚みをご確認のうえご判断くださいませ。`
            ]
          })
        };
      }

 case 'incoming_offer_reply': {
        const buyer = ctx.buyerClubName || '相手クラブ';
        const playerText = ctx.playerText || '所属選手';
        const outcomeLabel = ctx.outcomeLabel || '交渉回答';
        const feeText = ctx.feeText ? `（${ctx.feeText}）` : '';
        return {
          pages: pickByTone(sec, {
            active: [
              `GM、${playerText} の移籍交渉について、${buyer} から「${outcomeLabel}」${feeText}の回答が届きました！`,
              `オファー画面から条件を確認して、次の対応を決めましょう！`
            ],
            calm: [
              `${playerText} に関する ${buyer} との売却交渉について、「${outcomeLabel}」${feeText}の回答が到着しました。`,
              `条件の詳細をご確認のうえ、承諾・再交渉・拒否のいずれかをご判断ください。`
            ],
            polite: [
              `GM、${playerText} に関する ${buyer} との交渉につきまして、「${outcomeLabel}」${feeText}との回答が届いております。`,
              `オファー画面にて詳細をご確認のうえ、お手続きをお願いいたします。`
            ]
          })
        };
      }

 case 'incoming_offer_multi': {
        const count = Number(ctx.count) || 2;
        const hasNew = Boolean(ctx.hasNew);
        const hasReply = Boolean(ctx.hasReply);
        const subjectTxt = (hasNew && hasReply)
          ? '新たな獲得・レンタル打診と交渉回答'
          : (hasReply ? '売却交渉の回答' : '複数の獲得・レンタルオファー');
        return {
          pages: pickByTone(sec, {
            active: [
              `GM、本日だけでなんと計 ${count}件 の${subjectTxt}がクラブ本部へ届いています！`,
              `他クラブからの関心が一気に高まっていますね！一覧を確認して、放出・上乗せ交渉・引き止めをまとめて判断しましょう！`
            ],
            calm: [
              `本日、計 ${count}件 の${subjectTxt}が同時に到着しています。`,
              `一覧に各クラブの提示条件をまとめました。チーム編成と財務計画に照らし、それぞれの対応をご判断ください。`
            ],
            polite: [
              `GM、本日は計 ${count}件 の${subjectTxt}が相次いで届いております。`,
              `各案件の条件を一覧におまとめいたしました。オファー画面より順次ご確認・ご対応くださいませ。`
            ]
          })
        };
      }

 case 'sponsor_deadline_soon': {
        const daysLeft = ctx.daysLeft || 7;
        const pendingCount = ctx.pendingCount || 1;
 const jsonHit = tryPickJsonPages('sponsor_deadline_soon', { deadlineLabel, daysLeft, pendingCount }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、スポンサー契約の${deadlineLabel} の締切まであと ${daysLeft}日 となりました！現在まだ ${pendingCount}枠 が未契約のまま残っています。`,
 `期限を過ぎると来季まで一切の新規スポンサー契約ができなくなり、貴重な年間収益を丸ごと逃してしまいます。今のうちにお早めに契約を締結しておきましょう！`
            ],
            calm: [
 `スポンサー契約の受付${deadlineLabel} の期限まで残り ${daysLeft}日 です。未契約のスポンサー枠が ${pendingCount}件 残っています。`,
 `締切経過後はシーズン終了まで枠が凍結され、年間の安定収入を失う結果となります。安全圏の財政を維持するためにも早期締結を推奨します。`
            ],
            polite: [
 `GM、スポンサー契約の受付${deadlineLabel} の期限まで残り ${daysLeft}日 と迫ってまいりました。現在、未契約の枠が ${pendingCount}枠 残っております。`,
 `期限を過ぎますと今シーズン中のご契約ができなくなり、年間収入に大きな影響が生じてしまいます。お早めにお手続きくださいますようお願い申し上げます。`
            ]
          })
        };
      }

 case 'commercial_setup_reminder': {
 const jsonHit = tryPickJsonPages('commercial_setup_reminder', {}, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、リーグ開幕が目前なのに、今季の「スタジアム・チケット・グッズ設定」がまだ未決定のままですよ！`,
 `本拠地スタジアムとチケット・グッズの条件を固めて確定すると毎試合の収支計画が定まります。確定後は今季終了まで変更できないので、収支を見ながら仕上げましょう！`
            ],
            calm: [
 `リーグ戦の開幕が近づいていますが、今シーズンのスタジアム・チケット・グッズの興行計画が未確定の状態です。`,
 `確定後の変更は来季まで不可となりますが、適切な座席価格と黒字グッズの組み合わせを決めておかないとホーム開催の収益効率が落ちます。お早めに最終確認をご検討ください。`
            ],
            polite: [
 `GM、まもなくリーグ戦が開幕いたしますが、今季の「スタジアム・チケット・グッズ設定」がまだ未確定となっております。`,
 `興行計画は一度ご確定いただくとシーズン終了まで変更できない仕組みでございます。現在のファン規模に合うスタジアムやチケット価格をお確かめのうえ、お早めにご確定くださいませ。`
            ]
          })
        };
      }

 case 'contract_expiry_warning': {
        const count = ctx.expiringCount || 2;
 const namesText = ctx.namesText || '主力選手';
 const jsonHit = tryPickJsonPages('contract_expiry_warning', { expiringCount: count, namesText }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、注意報です！${namesText} など計 ${count}名 の契約残りが1年を切っています。`,
 `このまま更新しないと、1月以降は他クラブと移籍金ゼロでの来季事前合意を許したり、シーズン末に無償退団されたりして大損になります。今のうちに契約延長の交渉を始めましょう！`
            ],
            calm: [
 `契約管理上の懸念事項です。${namesText} を含む ${count}名 の登録選手が契約最終年に入っています。`,
 `無償流出および冬ウィンドウ以降の他クラブとの事前合意を防ぐため、戦力として残す選手は早期の契約更新、構想外なら売却での資金回収をご判断ください。`
            ],
            polite: [
 `GM、契約期間に関する大切なご報告でございます。${namesText} を含む計 ${count}名 の契約残りが1年となっております。`,
 `更新を行わないままシーズン終盤を迎えますと、他クラブとの事前合意や移籍金なしの無償退団につながりかねません。お早めに契約更新交渉をお進めくださいませ。`
            ]
          })
        };
      }

 case 'psr_or_board_crisis': {
        const isPsr = Boolean(ctx.isPsrBreach);
 const boardConfidence = typeof ctx.boardConfidence === 'number' ? ctx.boardConfidence : 40;
 const jsonHit = tryPickJsonPages(isPsr ? 'psr_crisis' : 'board_crisis', { boardConfidence }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
              isPsr
 ? `GM、財務アラートです！3年累積収支がPSR規律の許容ラインを超えかけています。このままでは理事会の評価も下がりかねません。`
 : `GM、理事会からの評価が大きく低下し警戒ラインに入っています。早急に流れを立て直す必要があります！`,
 `まずは移籍市場での高給選手の売却やレンタル放出で週給総額を抑えつつ、監督と戦術・スタメンを見直して次の数試合で確実に勝ち点を拾いにいきましょう。`
            ],
            calm: [
              isPsr
 ? `財務監査上の警告です。3年累積収支がPSR許容枠に対して赤字超過域に入っており、早急な是正措置が求められています。`
 : `理事会評価に関する警戒通知です。現在の評価が厳しい水準にあり、このまま目標順位から乖離すると解任リスクが現実味を帯びます。`,
 `即効性のある対策は、週給負担の重い余剰戦力の放出と獲得凍結によるコスト圧縮、および主力コンディションを優先した戦術調整です。次節からの軌道修正を強く推奨します。`
            ],
            polite: [
              isPsr
 ? `GM、クラブ財務について重大なご報告がございます。3年間の累積収支がPSR財務規律の許容範囲を下回っており、立て直しが急務でございます。`
 : `GM、理事会からの評価が大きく低下し、厳しい視線が向けられております。ここからの立て直しが非常に重要でございます。`,
 `高給選手の放出による週給圧縮やグッズ・チケット収支の見直しに加え、監督との連携による勝ち点の積み上げをご検討くださいませ。`
            ]
          })
        };
      }

 case 'offseason_guide': {
        const rank = ctx.rank || 1;
 const divLabel = ctx.divLabel || (typeof getDivisionCode === 'function' ? getDivisionCode('d1') : 'ENG-D1');
 const jsonHit = tryPickJsonPages('offseason_guide', { rank, divLabel }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `1シーズンの長丁場、本当にお疲れさまでした！${divLabel} を ${rank}位 で完走しましたね。ここからは来季に向けたオフシーズン期間に入ります！`,
 `オフの間にすべきことは「契約満了選手の延長・整理」「U-21ユースからの有望株昇格」「夏の市場での狙い目補強」の3つです。準備が整ったら「次シーズンへ」進みましょう！`
            ],
            calm: [
 `今シーズンの公式戦がすべて終了し、${divLabel} 最終順位 ${rank}位が確定しました。まずはここまでの指揮、お疲れさまでした。`,
 `オフシーズンは選手契約・世代交代・補強の最重要フェーズです。特に契約切れ間近の主力更新とユース有望株のトップ昇格を完了させた上で、次年度へ移行してください。`
            ],
            polite: [
 `今シーズンの全日程、誠にお疲れさまでございました。最終順位は ${divLabel} 第 ${rank}位 となり、これよりオフシーズンへと移行いたします。`,
 `オフ期間中は「契約残り1年選手の更新」「アカデミー有望株の昇格」「来季に向けた補強」をお進めいただけます。ご準備が整いましたら次シーズンへお進みくださいませ。`
            ]
          })
        };
      }

 case 'staff_required': {
 const jsonHit = tryPickJsonPages('staff_required', {}, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
 active: ['日程を進めるには、まず監督とコーチ陣の選任が必要です！スタッフを迎えて現場の体制を固めましょう。'],
 calm: ['カレンダー進行の前に、監督およびコーチ陣の選任を完了させて指導体制を整える必要があります。'],
 polite: ['日程を進める前に、監督とコーチ陣の選任が必要でございます。まずは指導陣のお手続きをお進めくださいませ。']
          })
        };
      }

 case 'outgoing_offer_reply': {
        const hasAgreed = Boolean(ctx.hasAgreed);
 const jsonHit = tryPickJsonPages(hasAgreed ? 'outgoing_offer_agreed' : 'outgoing_offer_counter', {}, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
              hasAgreed
 ? '送信していた獲得オファーに合意の返事が届きました！最終契約を結べば正式加入です！'
 : '獲得オファーに対して相手クラブからカウンター提案が届いています！届いた条件を見て再判断しましょう。'
            ],
            calm: [
              hasAgreed
 ? '獲得交渉中の選手について先方クラブとの合意が確認されました。合意内容をご確認のうえ最終締結の手続きを行ってください。'
 : '送信していた獲得オファーに対し相手クラブから対案が提示されました。予算と必要度を照らし合わせ、条件をご判断ください。'
            ],
            polite: [
              hasAgreed
 ? '送信していた獲得オファーに合意のお返事が届いております。最終契約の締結をお願いいたします。'
 : '送信していた獲得オファーに対する相手クラブからの回答が届いております。提示条件のご確認と再判断をお願いいたします。'
            ]
          })
        };
      }

 case 'outgoing_offer_reply_multi': {
        const count = Number(ctx.count) || 2;
        const agreedCount = Number(ctx.agreedCount) || 0;
        const counterCount = Number(ctx.counterCount) || 0;
        const summaryActive = agreedCount > 0 && counterCount > 0
          ? `合意が ${agreedCount}件、逆提示が ${counterCount}件 届いています！`
          : (agreedCount > 0
            ? `なんと ${agreedCount}件 でクラブ間合意に達しました！`
            : `${counterCount}件 すべてで相手クラブから逆提示が届いています！`);
        const summaryCalm = agreedCount > 0 && counterCount > 0
          ? `内訳はクラブ間合意 ${agreedCount}件、逆提示 ${counterCount}件 です。`
          : (agreedCount > 0
            ? `${agreedCount}件 の獲得交渉でクラブ間合意が確認されました。`
            : `${counterCount}件 の交渉について先方から対案が提示されています。`);
        const summaryPolite = agreedCount > 0 && counterCount > 0
          ? `クラブ間合意が ${agreedCount}件、逆提示が ${counterCount}件 でございます。`
          : (agreedCount > 0
            ? `${agreedCount}件 の交渉にてクラブ間合意のお返事をいただいております。`
            : `${counterCount}件 の交渉にて先方クラブより逆提示が届いております。`);
        return {
          pages: pickByTone(sec, {
            active: [
              `GM、送信していた獲得オファーのうち計 ${count}件 について相手クラブから一斉に回答が届きました！${summaryActive}`,
              `予算と登録枠のバランスを見ながら、優先順位をつけて契約締結や再提示を進めていきましょう！`
            ],
            calm: [
              `送信済みの獲得オファーについて、本日計 ${count}件 の回答が同時に到着しました。${summaryCalm}`,
              `各案件の提示条件を一覧にまとめましたので、予算配分を踏まえて順次ご対応ください。`
            ],
            polite: [
              `GM、送信しておりました獲得オファーにつきまして、計 ${count}件 のご回答がまとめて届いております。${summaryPolite}`,
              `一覧をご確認のうえ、オファー画面より本契約や再交渉をお進めくださいませ。`
            ]
          })
        };
      }

 case 'manager_hired': {
 const mgrName = ctx.mgrName || '新監督';
 const formation = ctx.formation || '4-3-3';
 const tacticLabel = ctx.tacticLabel || 'バランス';
 const wishPos = ctx.wishPos || 'スカッド全体の調整';
 const jsonHit = tryPickJsonPages('manager_hired', { mgrName, formation, tacticLabel, wishPos }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、${mgrName}監督との契約が完了しました！チームの初期布陣も監督が得意な「${formation} / ${tacticLabel}」に合わせて整えましたよ。`,
 `さっそく新監督から「${wishPos}」を強化したいと要望書が届いていますよ。推薦選手リストも確認して市場で動いてみましょう！`
            ],
            calm: [
 `${mgrName}監督の招聘が完了しました。チームの基準戦術と基本陣形は監督が得意とする「${formation} / ${tacticLabel}」の方針へ切り替わっています。`,
 `就任に伴い、新監督からは「${wishPos}」の補強要望が提出されています。予算枠と現有スカッドを見比べて優先度をご判断ください。`
            ],
            polite: [
 `GM、${mgrName}監督の ${formation}・${tacticLabel} 体制との契約が完了いたしました。チームの戦術方針も新監督のやり方に沿う形へ切り替え済みでございます。`,
 `新体制の初動として、監督より「${wishPos}」の補強要望を受け取っております。推薦候補をご確認のうえご検討くださいませ。`
            ]
          })
        };
      }

 case 'signing_manager_thanks': {
 const pName = ctx.playerName || '新戦力';
 const mgrName = ctx.mgrName || '監督';
        const isRec = Boolean(ctx.isRecommended);
 const pos = ctx.matchedPos || '';
        const jsonHit = tryPickJsonPages(
 isRec ? 'signing_manager_thanks_recommended' : 'signing_manager_thanks_depth',
          { playerName: pName, mgrName, matchedPos: pos },
          sec
        );
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、${pName}選手の獲得お疲れさまです！${mgrName}監督も「${isRec ? 'リクエスト通りの理想的な補強だ' : `${pos}の層が一気に厚くなった`}」と大喜びですよ！`
            ],
            calm: [
 `GM、${pName}選手の加入手続きご苦労さまでした。${mgrName}監督からも「${isRec ? '狙い通りの実力者を確保できた' : `${pos}の懸念が大きく緩和された`}」との評価が届いています。`
            ],
            polite: [
 `GM、${pName}選手のご獲得お疲れさまでございました。${mgrName}監督から「${isRec ? '推薦した狙い通りの戦力だ' : `${pos}の厚みが大きく改善した`}」と感謝のメッセージが届いております。`
            ]
          })
        };
      }

 case 'monthly_meeting': {
        const year = ctx.year || 2026;
        const month = ctx.month || 7;
 const conf = typeof ctx.boardConfidence === 'number' ? ctx.boardConfidence : 75;
        const isPsr = Boolean(ctx.isPsrBreach);
        const net = Number(ctx.netBalance || 0);
        const onTarget = Boolean(ctx.onTarget);
        const meetingKey = (isPsr || net < -5000)
 ? 'monthly_meeting_deficit'
 : (conf < 45 ? 'monthly_meeting_low_conf' : (onTarget ? 'monthly_meeting_on_target' : 'monthly_meeting_stable'));
        const jsonHit = tryPickJsonPages(meetingKey, { year, month }, sec);
        if (jsonHit) return jsonHit;
 let p2Polite = '現行の経営・編成ともに安定しております。次月も目標順位の維持へ向けて着実に進めてまいりましょう。';
 let p2Active = 'チームの流れは悪くありません！この調子を維持しつつ、来月の日程と選手コンディションを見極めていきましょう！';
 let p2Calm = '現行の数値は許容範囲内に収まっています。次月も収支バランスと選手疲労の管理を継続してください。';

        if (isPsr || net < -5000) {
 p2Polite = 'なお、今月は収支面でやや支出が先行しております。PSR基準を守るためにも給与や移籍収支のバランスにご留意くださいませ。';
 p2Active = 'ひとつ気になるのが収支の赤字幅です。来月は大型支出を少し抑えて財政ペースも整えていきたいですね！';
 p2Calm = '財務指標に赤字拡大傾向が見られます。次月は週給負担や補強支出の抑制を意識することを推奨します。';
        } else if (conf < 45) {
 p2Polite = 'ただいま理事会からの評価が低下傾向にございます。次月は戦術や起用の見直しを含め、早急に勝ち点を重ねることが最優先でございます。';
 p2Active = '少し理事会の目が厳しくなっています…！次の数試合で一気に流れを変えて、信頼を取り戻しましょう！';
 p2Calm = '理事会からの評価が厳しい水準です。結果が直結する時期ですので、ベストメンバーの維持と戦術適性の再点検を勧めます。';
        } else if (onTarget) {
 p2Polite = 'リーグ順位も目標圏内をしっかりと維持しており、理事会からも高い信頼を得られております。';
 p2Active = '目標圏内をバッチリキープできていて最高ですね！次月も自信を持って主導権を握っていきましょう！';
 p2Calm = '順位推移・財務規律ともに計画通りです。現在の軌道から外れぬよう、疲労管理を徹底してください。';
        }

        return {
          pages: pickByTone(sec, {
            active: [
 `GM、${month}月度の月次定例経営会議のお時間です！今月の戦績と収支決算、理事会評価をまとめてきました。`,
              p2Active
            ],
            calm: [
 `GM、${year}年${month}月度の定例経営会議を開始します。今月の戦績実績、収支決算、ならびに理事会評価をご確認ください。`,
              p2Calm
            ],
            polite: [
 `GM、${year}年${month}月度の月次定例経営会議のお時間でございます。今月の戦績ならびに財務決算の詳細をご報告申し上げます。`,
              p2Polite
            ]
          })
        };
      }

 case 'special_match_eve': {
 const matchLabel = ctx.matchLabel || '注目の一戦';
 const oppName = ctx.oppName || '強敵';
        const isHome = Boolean(ctx.isHome);
 const dateLabel = ctx.displayDate || '明日';
        const isDerby = Boolean(ctx.isDerby);
 const bonusLabel = ctx.fanBonusLabel || '大きな支持拡大とクラブ評価の上昇';
        const venueNote = isHome
 ? '本拠地での開催となり、サポーターの大動員による興行収入と士気の上昇が期待できます。'
 : '敵地でのアウェイ戦となりますが、勝利すればファンの熱気とクラブの評価が一気に高まります。';
 const jsonHit = tryPickJsonPages('special_match_eve', {
          displayDate: dateLabel,
          matchLabel,
          oppName,
          venueNote,
 eventLead: isDerby ? '伝統のダービー勝利は' : '大一番での勝利は',
          bonusLabel
        }, sec);
        if (jsonHit) return jsonHit;

        return {
          pages: pickByTone(sec, {
            active: [
 `GM、明日 ${dateLabel} はいよいよ「${matchLabel}」 vs ${oppName}です！街中やSNSでもすでに話題沸騰ですよ！`,
 `${venueNote} ${isDerby ? '伝統のダービー勝利は' : '大一番での勝利は'}${bonusLabel}に直結します。スタメンと戦術を万全に整えて迎え撃ちましょう！`
            ],
            calm: [
 `明日 ${dateLabel} は注目カード「${matchLabel}」 vs ${oppName}が控えています。通常の公式戦以上にクラブの威信とファンの関心が集まる一戦です。`,
 `${venueNote} 勝てば${bonusLabel}が見込める一方、疲労管理と戦術の噛み合わせが鍵を握ります。事前編成をご確認ください。`
            ],
            polite: [
 `GM、明日 ${dateLabel} はいよいよ「${matchLabel}」 vs ${oppName}でございます。ファンやメディアの注目も一段と高まっております。`,
 `${venueNote} 勝利いたしますと${bonusLabel}につながりますので、試合前に先発や戦術をご確認のうえ大一番へ臨みましょう。`
            ]
          })
        };
      }

      case 'match_report': {
        const comp = ctx.compLabel || '公式戦';
        const opp = ctx.oppName || '対戦相手';
        const myScore = Number(ctx.myScore || 0);
        const oppScore = Number(ctx.oppScore || 0);
        const res = ctx.resultLabel || '終了';
        const won = Boolean(ctx.won);
        const draw = Boolean(ctx.draw);
        const diff = myScore - oppScore;
        const isFinal = Boolean(ctx.isFinal);
        const isSeasonComplete = Boolean(ctx.isSeasonComplete);

        if (isSeasonComplete) {
          let finalSpeech = '';
          if (won && isFinal) {
            finalSpeech = pickByTone(sec, {
              active: `GM、やりましたね！！${comp} で ${opp} を ${myScore}-${oppScore} で破り、最高の形で今季の全公式戦を締めくくりました！最終戦の収支をまとめましたので、シーズン終了日へ進んで総括を行いましょう！`,
              calm: `GM、${comp} 優勝おめでとうございます。${opp} に ${myScore}-${oppScore} で勝利し、今季の全公式戦を完走しました。最終戦の収支をご確認のうえ、シーズン終了日へお進みください。`,
              polite: `GM、${comp} での優勝、誠におめでとうございます。${opp} に ${myScore}-${oppScore} で見事勝利し、今季の全公式戦を締めくくりました。最終戦の収支をご報告申し上げます。`
            });
          } else if (won) {
            finalSpeech = pickByTone(sec, {
              active: `GM、1シーズンお疲れさまでした！最終戦 ${comp}・${opp} 戦を ${myScore}-${oppScore} の勝利で締めくくりましたね！収支をまとめましたので、シーズン終了日へ進んで総括しましょう！`,
              calm: `GM、今季の全公式戦が終了しました。最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} / ${res}。収支をご確認のうえ、シーズン終了日へお進みください。`,
              polite: `GM、今季の全公式戦、誠にお疲れさまでございました。最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} / ${res} でございました。収支をご報告申し上げます。`
            });
          } else if (draw) {
            finalSpeech = pickByTone(sec, {
              active: `GM、1シーズンお疲れさまでした！最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} のドローで今季全公式戦が終了しました。収支を確認してシーズン終了日へ進みましょう！`,
              calm: `GM、今季の全公式戦を完走しました。最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} / ${res}。収支をご確認のうえ、シーズン終了日へお進みください。`,
              polite: `GM、今季の全公式戦、誠にお疲れさまでございました。最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} / ${res} でございました。収支をご報告申し上げます。`
            });
          } else {
            finalSpeech = pickByTone(sec, {
              active: `GM、最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} と悔しい結末でしたが、1シーズン本当にお疲れさまでした！収支を確認してシーズン終了日へ進みましょう。`,
              calm: `GM、最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} / ${res} に終わりました。今季の全公式戦はこれで終了です。収支をご確認のうえ、シーズン終了日へお進みください。`,
              polite: `GM、最終戦 ${comp}・${opp} 戦は ${myScore}-${oppScore} / ${res} と厳しい結果となりましたが、1シーズン誠にお疲れさまでございました。最終戦の収支をご報告申し上げます。`
            });
          }
          return { pages: [finalSpeech] };
        }

        const matchKey = (won && isFinal)
 ? 'match_report_win_final'
 : (won && diff >= 3 ? 'match_report_win_big' : (won ? 'match_report_win' : (draw ? 'match_report_draw' : 'match_report_loss')));
        const jsonHit = tryPickJsonPages(matchKey, {
          compLabel: comp,
          oppName: opp,
          myScore,
          oppScore,
          resultLabel: res
        }, sec);
        if (jsonHit) return jsonHit;

 let speechText = '';
        if (won && isFinal) {
          speechText = pickByTone(sec, {
 active: `GM、やりましたね！！${comp} で ${opp} を ${myScore}-${oppScore} で破り、見事タイトル獲得です！今試合の収支も最高ですよ！`,
 calm: `GM、${comp} 優勝おめでとうございます。${opp} に ${myScore}-${oppScore} で勝利し、最高の結果を手にしました。収支明細と次期日程をご確認ください。`,
 polite: `GM、${comp} での優勝、誠におめでとうございます！${opp} に ${myScore}-${oppScore} で見事勝利いたしました。試合の収支と今後の予定をご報告申し上げます。`
          });
        } else if (won && diff >= 3) {
          speechText = pickByTone(sec, {
 active: `GM、${comp} で ${opp} に ${myScore}-${oppScore} の圧勝です！攻撃陣が完全に噛み合いましたね。収支と次戦予定もまとめました！`,
 calm: `GM、${comp} の ${opp} 戦は ${myScore}-${oppScore} と点差をつけての快勝でした。勢いを維持しつつ、今試合の収支と次戦スケジュールをご確認ください。`,
 polite: `GM、${comp}・${opp} 戦は ${myScore}-${oppScore} の見事な快勝でございました。今試合の収支明細ならびに次戦の予定をご報告いたします。`
          });
        } else if (won) {
          speechText = pickByTone(sec, {
 active: `GM、${comp} 勝利おめでとうございます！${opp} 戦 ${myScore}-${oppScore}、しっかり勝ち切りましたね！試合収支と次戦予定です。`,
 calm: `GM、${comp} の ${opp} 戦 ${myScore}-${oppScore} / ${res} にて勝ち点と結果を確保しました。収支と次戦予定をご確認ください。`,
 polite: `GM、${comp}・${opp} 戦 ${myScore}-${oppScore} / ${res} お疲れさまでございました。今試合の収支と次戦スケジュールをご報告いたします。`
          });
        } else if (draw) {
          speechText = pickByTone(sec, {
 active: `GM、${comp} の ${opp} 戦は ${myScore}-${oppScore} のドローでした。接戦を粘りましたね！今回の収支と次回日程をまとめました。`,
 calm: `GM、${comp} ${myScore}-${oppScore} / ${res} の集計結果です。勝ち点を分け合う形となりましたが、収支と次戦予定を確認して次に備えましょう。`,
 polite: `GM、${comp} の結果 ${myScore}-${oppScore} / ${res} および今試合の収支と次戦スケジュールをご報告いたします。`
          });
        } else {
          speechText = pickByTone(sec, {
 active: `GM、${comp} の ${opp} 戦 ${myScore}-${oppScore}は悔しい結果になりましたね…。切り替えが大事です！収支と次戦日程を確認しましょう。`,
 calm: `GM、${comp}・${opp} 戦 ${myScore}-${oppScore} / ${res} は厳しい結果となりました。課題と疲労を見直し、次節での修正を図りましょう。`,
 polite: `GM、${comp}、${opp} 戦 ${myScore}-${oppScore}・${res} お疲れさまでございました。悔しい結果ではございますが、今回の収支と次回試合予定をご報告申し上げます。`
          });
        }
        return { pages: [speechText] };
      }

 case 'player_injury': {
 const pName = ctx.playerName || '選手';
 const pos = ctx.pos || '';
 const posPrefix = pos ? `${pos} ` : '';
 const diagnosis = ctx.diagnosis || '負傷';
 const sevLabel = ctx.severityLabel || '中傷';
 const normalDur = ctx.normalDurText || '数週間';
 const fastDur = ctx.fastDurText || '短縮見込み';
 const costTxt = ctx.medicalCostText || `${typeof getCurrencySymbol === 'function' ? getCurrencySymbol() : '£'}400k`;
        const grade = Number(ctx.grade || 2);
 const sourceLabel = ctx.sourceLabel || '公式戦';
 const injKey = grade >= 4 ? 'player_injury_grade4' : (grade === 3 ? 'player_injury_grade3' : 'player_injury_grade2');
        const jsonHit = tryPickJsonPages(injKey, {
          sourceLabel,
          posPrefix,
          playerName: pName,
          diagnosis,
          severityLabel: sevLabel,
          normalDurText: normalDur,
          fastDurText: fastDur,
          medicalCostText: costTxt
        }, sec);
        if (jsonHit) return jsonHit;

        if (grade >= 4) {
          return {
            pages: pickByTone(sec, {
              active: [
 `GM、緊急のメディカル報告です！${sourceLabel}で ${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」を負ってしまいました…。`,
 `通常リハビリでは ${normalDur} もの超長期離脱になり、能力・体質面への後遺症も心配されます。費用は ${costTxt} かかりますが、専門医治療で ${fastDur} へ縮めて負荷を和らげるかご判断ください！`
              ],
              calm: [
 `GM、緊急の負傷報告です。${sourceLabel}で ${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」と診断され、通常リハビリでは ${normalDur} の離脱が見込まれます。`,
 `長期離脱に伴う走力・フィジカル低下および再発リスクを抑えるには、欧州専門医の手配 ${costTxt} / ${fastDur} が有効です。治療方針をご指示ください。`
              ],
              polite: [
 `GM、大変申し上げにくい緊急のご報告がございます。${sourceLabel}におきまして、${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」と診断されました。`,
 `通常リハビリでは ${normalDur} の長期離脱が避けられない見込みでございます。能力低下や再発リスクを軽減するため、専門医による治療 ${costTxt} / ${fastDur} を手配されるかご判断をお願いいたします。`
              ]
            })
          };
        }
        if (grade === 3) {
          return {
            pages: pickByTone(sec, {
              active: [
 `GM、メディカルチームから厳しい知らせが届きました。${sourceLabel}で ${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」との診断です。`,
 `このまま通常リハビリだと ${normalDur} の離脱となりますが、専門医治療 ${costTxt} なら ${fastDur} へ短縮して後遺症も軽減できます。どう進めましょうか？`
              ],
              calm: [
 `GM、負傷報告です。${sourceLabel}で ${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」を負い、通常リハビリでは ${normalDur} の離脱見込みとなっています。`,
 `専門医 ${costTxt} を手配すれば ${fastDur} への短縮に加え、能力・体質への影響を最小限に抑えられます。方針をお選びください。`
              ],
              polite: [
 `GM、メディカル部門よりご報告が上がっております。${sourceLabel}で ${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」と診断され、通常リハビリで ${normalDur} の離脱見込みでございます。`,
 `専門医による先進治療 ${costTxt} をご利用になれば ${fastDur} まで短縮し後遺症も抑えられますが、いかがいたしましょうか。`
              ]
            })
          };
        }
        return {
          pages: pickByTone(sec, {
            active: [
 `GM、${sourceLabel}から負傷報告が入りました。${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」で ${normalDur} の離脱見込みです。`,
 `専門医治療 ${costTxt} で ${fastDur} に早めるか、費用を抑えて通常リハビリでじっくり治すか、方針を決めておきましょう！`
            ],
            calm: [
 `GM、メディカル報告です。${sourceLabel}で ${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」を負い、復帰まで ${normalDur} を見込んでいます。`,
 `専門医治療 ${costTxt} / ${fastDur} か通常リハビリかをご選択ください。代役起用については監督側でも連動して調整可能です。`
            ],
            polite: [
 `GM、${sourceLabel}における負傷についてご報告申し上げます。${posPrefix}${pName} が「${diagnosis} ${sevLabel} 」により ${normalDur} ほど戦列を離れる見通しでございます。`,
 `専門医の治療 ${costTxt} / ${fastDur} を手配されるか、通常リハビリにて復帰を待たれるか、ご指示いただけますでしょうか。`
            ]
          })
        };
      }

 case 'sponsor_signed': {
        const signedCount = ctx.signedCount || 1;
 const annualText = ctx.annualText || `${typeof getCurrencySymbol === 'function' ? getCurrencySymbol() : '£'}0`;
 const bonusClause = ctx.bonusClause || '';
 const jsonHit = tryPickJsonPages('sponsor_signed', { signedCount, annualText, bonusClause }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
 active: [`GM、スポンサー契約${signedCount}件バッチリ締結完了です！基本年額計 ${annualText} の心強い収入になりますよ！${bonusClause}`],
 calm: [`スポンサー契約${signedCount}件 基本年額計 ${annualText} の締結手続きを完了しました。${bonusClause}年間収支の見通しが安定します。`],
 polite: [`GM、スポンサー契約 ${signedCount}件・基本年額計 ${annualText} の締結が完了いたしました。${bonusClause}今季の財務基盤が一段と安定いたします。`]
          })
        };
      }

 case 'commercial_confirmed': {
 const stadiumName = ctx.stadiumName || '本拠地スタジアム';
 const capacityText = ctx.capacityText || '10,000席';
 const attendanceText = ctx.attendanceText || '8,000人';
 const _symFin = typeof getCurrencySymbol === 'function' ? getCurrencySymbol() : '£';
  const netText = ctx.netText || `+${_symFin}0`;
 const costText = ctx.costText || `${_symFin}0`;
        const isNewStadium = Boolean(ctx.isNewStadium);
 const jsonKey = isNewStadium ? 'commercial_confirmed_new_stadium' : 'commercial_confirmed';
        const jsonHit = tryPickJsonPages(jsonKey, { stadiumName, capacityText, attendanceText, netText, costText }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
              isNewStadium
 ? `GM、新スタジアム ${stadiumName} ${capacityText} の完成おめでとうございます！予想来場 ${attendanceText}・純収益 ${netText} の新時代の幕開けですね！`
 : `GM、今季の興行計画が確定しました！${stadiumName} ${capacityText} で予想来場 ${attendanceText}・1試合純収益 ${netText} の見込みですよ！`
            ],
            calm: [
              isNewStadium
 ? `新本拠地 ${stadiumName} ${capacityText} の建設費 ${costText} を精算し、今季の興行計画を確定しました。1試合予想純収益は ${netText} です。`
 : `${stadiumName} ${capacityText} を軸とした今季の興行計画を確定しました。想定来場 ${attendanceText}・予想純収益 ${netText} です。`
            ],
            polite: [
              isNewStadium
 ? `GM、新本拠地 ${stadiumName} ${capacityText} の完成および今季興行計画の確定、誠におめでとうございます。1試合予想純収益は ${netText} の見込みでございます。`
 : `GM、${stadiumName} 収容 ${capacityText} を本拠地とする今季の興行計画が確定いたしました。1試合予想純収益は ${netText} の見込みでございます。`
            ]
          })
        };
      }

      case 'club_identity_confirmed': {
        const clubName = ctx.clubName || '当クラブ';
        const shortCode = ctx.shortCode || 'FC';
        const seasonText = ctx.seasonText || '今季';
        const jsonHit = tryPickJsonPages('club_identity_confirmed', { clubName, shortCode, seasonText }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
            active: [
              `GM、${seasonText}の${clubName}のエンブレムとユニフォームが決まりましたね！すごくカッコいい仕上がりです！なお、リーグ開幕まではいつでも変更できますので、気分を変えたくなったらまた調整しましょうね！`
            ],
            calm: [
              `${seasonText}の${clubName}のエンブレムおよびユニフォームを登録しました。なお、リーグ開幕戦の前日までは再変更が可能です。調整が必要な場合は開幕前にお済ませください。`
            ],
            polite: [
              `GM、${seasonText}の${clubName}のエンブレムおよびユニフォームをご確定いただきありがとうございます。なお、リーグ開幕戦の前日まではいつでもデザインを変更いただけますので、気になる点があればお気軽に調整くださいませ。`
            ]
          })
        };
      }

 case 'manager_contract_expired': {
 const mgrName = ctx.mgrName || '現監督';
 const formation = ctx.formation || '4-3-3';
 const tacticLabel = ctx.tacticLabel || 'バランス';
 const trust = typeof ctx.trust === 'number' ? ctx.trust : 75;
 const jsonHit = tryPickJsonPages('manager_contract_expired', { mgrName, formation, tacticLabel, trust }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
 active: [`GM、${mgrName}監督の契約が満了しています！違約金ゼロで新監督へバトンタッチもできますし、契約延長で続投も選べますよ。今季の指揮官を決めましょう！`],
 calm: [`${mgrName}監督 ${formation} / ${tacticLabel}・信頼度 ${trust}% との契約が満了状態です。日程進行の前に、契約延長による続投か新監督への交代かをご決定ください。`],
 polite: [`GM、${mgrName}監督 得意：${formation} / ${tacticLabel}・信頼度 ${trust}% との契約が満了しております。新シーズンに向けて、続投 契約延長 か新監督への交代かをご判断くださいませ。`]
          })
        };
      }

 case 'coach_contract_expired': {
 const coachName = ctx.coachName || 'コーチ';
 const roleLabel = ctx.roleLabel || '専門';
 const specialty = ctx.specialty || '実戦指導型';
 const remainingCountNote = ctx.remainingCountNote || '';
 const jsonHit = tryPickJsonPages('coach_contract_expired', { coachName, roleLabel, specialty, remainingCountNote }, sec);
        if (jsonHit) return jsonHit;
        return {
          pages: pickByTone(sec, {
 active: [`GM、${roleLabel}担当の${coachName}コーチ ${specialty} の契約が満了しています！${remainingCountNote}契約更新で続投するか、退任・交代するか決めましょう！`],
 calm: [`${roleLabel}コーチの${coachName}氏 ${specialty} が契約満了状態です。${remainingCountNote}日程進行の前に、更新・退任・交代のいずれかをご選択ください。`],
 polite: [`GM、${roleLabel}担当の${coachName}コーチ ${specialty} との契約が満了しております。${remainingCountNote}新シーズンに向けて、契約更新か退任・交代かをご判断くださいませ。`]
          })
        };
      }

      case 'loan_recall_prompt': {
        const playerName = ctx.playerName || '対象選手';
        const destName = ctx.destName || 'レンタル先';
        return {
          pages: pickByTone(sec, {
            active: [`GM、${destName} へ貸し出している ${playerName} 選手を呼び戻しますか？呼び戻し条項があるので、費用ゼロですぐに合流できますよ！`],
            calm: [`${destName} へ期限付き移籍中の ${playerName} について、呼び戻し条項の行使確認です。費用はかからず即座にトップチームへ合流します。`],
            polite: [`GM、${destName} へ貸し出しております ${playerName} 選手の呼び戻し確認でございます。条項に基づき無償で即座にチームへ復帰させることができます。`]
          })
        };
      }

      case 'loan_buy_option_prompt': {
        const playerName = ctx.playerName || '対象選手';
        const fromName = ctx.fromName || '所属元クラブ';
        const feeText = ctx.feeText || '';
        const isSeasonEnd = Boolean(ctx.isSeasonEnd);
        const canAfford = ctx.canAfford !== false;
        if (isSeasonEnd) {
          return {
            pages: pickByTone(sec, {
              active: [canAfford
                ? `GM、${playerName} 選手のレンタル期間が終了します！買取オプション（${feeText}）を行使して完全移籍にするか、所属元へ返却するか決めましょう！`
                : `GM、${playerName} 選手のレンタル期間が終了しますが、現在は予算面の条件を満たしていないようです。詳細をご確認のうえ判断しましょう。`],
              calm: [canAfford
                ? `${playerName} のレンタル期間満了に伴う最終確認です。設定済みの買取オプション（${feeText}）を行使して完全移籍とするか、返却するかご選択ください。`
                : `${playerName} のレンタル期間が満了します。現在は買取オプション（${feeText}）の実行条件を満たしていないため、詳細を確認のうえ返却をご判断ください。`],
              polite: [canAfford
                ? `GM、${playerName} 選手のレンタル期間が終了いたします。設定済みの買取オプション（${feeText}）を行使して完全移籍とするか、所属元へ返却するかをご判断くださいませ。`
                : `GM、${playerName} 選手のレンタル期間が終了いたしますが、現在は予算面の条件により買取オプション（${feeText}）を行使できない状況でございます。詳細をご確認くださいませ。`]
            })
          };
        }
        return {
          pages: pickByTone(sec, {
            active: [canAfford
              ? `GM、${fromName} からレンタル加入中の ${playerName} 選手ですね！設定されている買取オプション（${feeText}）を行使して完全移籍に切り替えますか？`
              : `GM、${playerName} 選手の買取オプション（${feeText}）ですが、現在は予算条件が足りないみたいです。詳細を確認してみてください！`],
            calm: [canAfford
              ? `${fromName} からレンタル加入中の ${playerName} について、買取オプション（${feeText}）の行使確認です。条件を確認のうえ実行をご判断ください。`
              : `${playerName} の買取オプション（${feeText}）は、現在の予算状況では行使できません。不足内容をご確認ください。`],
            polite: [canAfford
              ? `GM、${fromName} よりレンタル加入中の ${playerName} 選手について、設定済みの買取オプション（${feeText}）を行使して完全移籍へ切り替えますでしょうか。`
              : `GM、${playerName} 選手の買取オプション（${feeText}）でございますが、現在は予算面の条件を満たしておりません。詳細をご確認のうえご検討くださいませ。`]
          })
        };
      }

      default:
 return { pages: [ctx.fallbackSpeech || ''] };
    }
  }

  function getOfficeBriefingAdvice(ctx = {}, sec = null) {
    if (ctx.staffMissing) {
 const hit = tryPickJsonText('office_staff_missing', {}, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: 'まずは監督とコーチ陣の選任からスタートしましょう！',
 calm: '日程進行前に、監督・コーチ陣の選任を完了させてください。',
 polite: 'まずは監督・コーチ陣の選任をお進めくださいませ。'
      });
    }
    if (ctx.isDeadlineDay) {
 const hit = tryPickJsonText('office_deadline_day', {}, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: '今日は移籍最終日です！合意済み契約の締結漏れにご注意を！',
 calm: '移籍市場最終日です。未処理オファーは本日24時に失効します。',
 polite: '本日は移籍最終日でございます。オファーの最終確認をお願いいたします。'
      });
    }
    if (ctx.pendingCommercialSetup) {
 const hit = tryPickJsonText('office_pending_commercial', {}, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: 'スタジアム・チケット・グッズの興行計画を確定させて収益を固めましょう！',
 calm: '興行計画が未確定です。お早めに今季設定を確定してください。',
 polite: '今季のスタジアム・興行計画のご確定をお待ちしております。'
      });
    }
 if (ctx.hasPendingSponsors && typeof ctx.sponsorDaysLeft === 'number' && ctx.sponsorDaysLeft <= 14) {
 const hit = tryPickJsonText('office_sponsor_deadline', { sponsorDaysLeft: ctx.sponsorDaysLeft }, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: `スポンサー契約の締切まで残り${ctx.sponsorDaysLeft}日です！今のうちに締結しましょう！`,
 calm: `スポンサー受付終了まで残り${ctx.sponsorDaysLeft}日。未契約枠の確保を推奨します。`,
 polite: `スポンサー契約の期限まで残り${ctx.sponsorDaysLeft}日でございます。お早めにご確認ください。`
      });
    }
    if (ctx.isMatchDay) {
 const hit = tryPickJsonText('office_match_day', { matchLabel: ctx.matchLabel || '試合当日' }, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: `本日は ${ctx.matchLabel || '試合当日'} です！スタメンと戦術の最終チェックをお願いします！`,
 calm: `本日は試合当日です。出場メンバーと疲労状態を確認の上、キックオフへ。`,
 polite: `本日は試合日でございます。先発編成をご確認のうえ試合へお進みください。`
      });
    }
 if (ctx.isPsrBreach || (typeof ctx.boardConfidence === 'number' && ctx.boardConfidence < 50)) {
 const hit = tryPickJsonText('office_crisis', {}, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: '財務・理事会評価が警戒ラインです。収支と起用を見直して立て直しましょう！',
 calm: '財政状況または理事会評価が厳しい状況です。週給圧縮と勝ち点確保を優先してください。',
 polite: '財務規律と理事会評価に警戒が出ております。収支と戦術の調整をご検討ください。'
      });
    }
    if ((ctx.urgentExpiringCount || 0) > 0) {
 const hit = tryPickJsonText('office_expiring_contracts', { urgentExpiringCount: ctx.urgentExpiringCount }, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: `契約残り1年の選手が${ctx.urgentExpiringCount}名います！流出前に更新交渉を！`,
 calm: `契約最終年の選手が${ctx.urgentExpiringCount}名在籍。更新か売却かをご判断ください。`,
 polite: `契約満了が近い選手が${ctx.urgentExpiringCount}名おります。早めの更新をご検討ください。`
      });
    }
    if (ctx.isWindowOpen && (ctx.openOfferCount || 0) > 0) {
 const hit = tryPickJsonText('office_open_offers', { openOfferCount: ctx.openOfferCount }, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: `進行中の移籍オファーが${ctx.openOfferCount}件あります！条件を確認しましょう！`,
 calm: `移籍市場で${ctx.openOfferCount}件の交渉が動いています。届いた条件をご確認ください。`,
 polite: `現在${ctx.openOfferCount}件の移籍交渉が進行中でございます。ご確認をお願いいたします。`
      });
    }
    if (ctx.isPlayerSeasonCompleted && !ctx.isSeasonOver) {
      return pickByTone(sec, {
        active: '今季の公式戦お疲れさまでした！シーズン終了日（6/30）へ進んで総括会見と各大会結果を確認しましょう！',
        calm: '自チームの今季公式戦はすべて終了しました。「シーズン終了へ」から6/30へ進み、総括会見と各大会結果を確認できます。',
        polite: '今季の全公式戦、誠にお疲れさまでございました。シーズン終了日へお進みいただき、総括をご確認くださいませ。'
      });
    }
    if ((ctx.winStreak || 0) >= 3) {
 const hit = tryPickJsonText('office_win_streak', { winStreak: ctx.winStreak }, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: `${ctx.winStreak}連勝中で絶好調ですね！このまま連勝記録を伸ばしましょう！`,
 calm: `${ctx.winStreak}連勝と好調を維持。疲労蓄積だけ注視しつつ継続を推奨します。`,
 polite: `${ctx.winStreak}連勝と素晴らしい勢いでございます。この流れを大切にしてまいりましょう。`
      });
    }
    if ((ctx.lossStreak || 0) >= 2) {
 const hit = tryPickJsonText('office_loss_streak', { lossStreak: ctx.lossStreak }, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: `直近は少し苦しい流れですが、戦術や先発の入れ替えで必ず立て直せます！`,
 calm: `連敗を止めるため、相手に応じた戦術切替と疲労選手の休養をご検討ください。`,
 polite: `厳しい結果が続いておりますが、編成と戦術の調整で巻き返しを図りましょう。`
      });
    }
    if (ctx.isSeasonOver) {
 const hit = tryPickJsonText('office_offseason', {}, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: 'オフシーズン中です！契約更新やユース昇格を済ませて来季へ備えましょう！',
 calm: 'オフシーズン期間です。世代交代と市場補強を整理した上で次季へ移行してください。',
 polite: 'オフシーズン期間でございます。契約更新や来季補強をお進めくださいませ。'
      });
    }
    if (ctx.canEditClubIdentity && !ctx.identityCustomizedThisSeason) {
 const hit = tryPickJsonText('office_preseason_identity', {}, sec);
      if (hit) return hit;
      return pickByTone(sec, {
 active: '開幕前までエンブレムと Home / Away ユニフォームを新調できますよ！ぜひ確認してみてください！',
 calm: 'プレシーズン期間中に限り、エンブレムおよび Home / Away ユニフォームのデザイン改定が可能です。',
 polite: '開幕戦の前日まで、エンブレムおよび Home / Away ユニフォームのデザイン変更が可能でございます。'
      });
    }
 const defaultHit = tryPickJsonText('office_default', {}, sec);
    if (defaultHit) return defaultHit;
    return pickByTone(sec, {
 active: '各業務を確認しながら、次の試合に向けて準備を進めていきましょう！',
 calm: '直近のスケジュールと選手コンディションを確認し、次節へ備えてください。',
 polite: '本日のクラブ業務と次回日程をご確認のうえ、順次お進めくださいませ。'
    });
  }

  function getTabTourStepDialogue(stepKey, sec = null) {
    const keyMap = {
      office_matchday: 'tab_tour_office_matchday',
      office_tasks: 'tab_tour_office_tasks',
      office_comm: 'tab_tour_office_comm',
      team_standings: 'tab_tour_team_standings',
      team_schedule: 'tab_tour_team_schedule',
      roster_board: 'tab_tour_roster_board',
      roster_players: 'tab_tour_roster_players',
      market_search: 'tab_tour_market_search',
      market_offers: 'tab_tour_market_offers',
      facilities_finance: 'tab_tour_facilities_finance',
      facilities_commercial: 'tab_tour_facilities_commercial',
      facilities_staff: 'tab_tour_facilities_staff',
      office: 'tab_tour_office',
      team: 'tab_tour_team',
      roster: 'tab_tour_roster',
      market: 'tab_tour_market',
      facilities: 'tab_tour_facilities'
    };
    const jsonKey = keyMap[stepKey];
    if (jsonKey) {
      const hit = tryPickJsonText(jsonKey, {}, sec);
      if (hit) return hit;
    }
    const fallbacks = {
      office_matchday: {
        active: 'まずはここで次の試合と日程進行をチェックです！一気に次戦まで進めたり、+1日ずつや日付指定スキップも使い分けられますよ！',
        calm: '次戦情報と日程進行の操作部です。次戦へ進める、1日進める、日付指定スキップの3通りを目的に応じて使い分けます。',
        polite: 'まずはこちらで次戦の相手と日時をご確認いただけます。次の試合まで一気に進めるほか、1日ずつ進行したり日付を指定して進めることも可能でございます。'
      },
      office_tasks: {
        active: 'ここが優先事項リストです！指導陣の招聘やスポンサー契約、興行計画、到着オファーなど、今やるべきことが自動で並びます！',
        calm: '優先事項の一覧です。指導陣編成、スポンサー契約、興行計画、交渉対応など未処理の重要タスクが優先度順に並びます。',
        polite: '優先事項には、監督・コーチ陣の招聘やスポンサー契約、興行計画、届いたオファーなど今対応すべき重要業務が並びます。'
      },
      office_comm: {
        active: 'ここがクラブ通信です！受信箱の連絡や最新ニュース、サポーターのSNS反応までまとめてチェックできますよ！',
        calm: '受信箱、ニュース、SNSの反応を集約した情報欄です。理事会や現場からの連絡、世論の推移をここで確認します。',
        polite: 'クラブ通信では、理事会や現場からの受信箱、最新ニュース、サポーターのSNS反応をまとめてご覧いただけます。'
      },
      team_standings: {
        active: '大会タブの順位表です！リーグやカップ戦の現在地、勝ち点差、目標順位や昇降格ラインがひと目で分かりますよ！',
        calm: 'リーグおよびカップ戦の順位表です。勝ち点、得失点差、大会出場圏や昇降格ラインと目標順位の乖離を確認します。',
        polite: '大会タブの順位表でございます。リーグ戦やカップ戦の現在順位、勝ち点、昇降格圏や出場圏のラインをご確認いただけます。'
      },
      team_schedule: {
        active: 'ここが日程・結果です！今後の連戦や過去の試合スコアが見られて、試合をタップすれば詳細データも振り返れます！',
        calm: '公式戦の日程と結果一覧です。連戦の過密具合や過去の試合詳細を確認できます。隣のスタッツ・記録・表彰で個人成績や歴代履歴も参照できます。',
        polite: '日程・結果では、今季の公式戦カレンダーや過去の試合スコアを確認できます。隣のスタッツや記録・表彰もあわせてご活用くださいませ。'
      },
      roster_board: {
        active: 'スカッドの作戦ボードです！今のフォーメーションや先発11名、適性ポジションや疲労状態までピッチ上でまる分かりですよ！',
        calm: '作戦ボードです。フォーメーション、先発配置、ポジション適性、疲労および負傷状況をピッチ上で一覧できます。',
        polite: 'スカッドタブの作戦ボードでございます。先発11名の配置、ポジション適性、疲労や負傷の状態をピッチ上でご確認いただけます。'
      },
      roster_players: {
        active: 'ここが選手一覧です！全員の能力・年齢・週給・契約年数をまとめて比べられて、契約更新や放出リスト登録もここからできます！',
        calm: '所属全選手の能力、年齢、週給、契約残年数を比較する一覧です。各選手の詳細から契約更新や放出・レンタル設定を行います。',
        polite: '選手一覧では、所属選手全員の能力・年齢・週給・契約残年数を比較できます。契約更新や放出リストの設定も各選手から行えます。'
      },
      market_search: {
        active: '移籍の選手市場です！ポジションや年齢、評価、市場価値で絞り込んで、世界中の選手やフリー選手を探せますよ！',
        calm: '選手市場です。ポジション、年齢、評価、予算等の条件で検索し、獲得打診や獲得ターゲットへの登録を行います。',
        polite: '移籍タブの選手市場でございます。ポジションや年齢、評価値、移籍金などで候補を絞り込み、獲得オファーやターゲット登録が可能です。'
      },
      market_offers: {
        active: 'ここがオファー管理です！自分が送った獲得オファーの返事や、他クラブからの買取・レンタル打診が全部ここに届きます！',
        calm: '送受信オファーの管理窓口です。獲得交渉の回答確認、最終契約の締結、ならびに他クラブからの獲得・レンタル打診を処理します。',
        polite: 'オファーでは、こちらから送った獲得交渉の返答や、他クラブから届いた買取・レンタル打診への回答をまとめて管理できます。'
      },
      facilities_finance: {
        active: 'クラブタブの財務・予算です！総資金だけでなく、週給を引いた安全移籍予算や週給残枠、PSR収支までここで確認できます！',
        calm: '財務・予算画面です。クラブ資金、安全移籍予算、週給残枠、PSR規律の収支状況、ならびにスポンサー契約を統括します。',
        polite: 'クラブタブの財務・予算でございます。クラブ資金、安全移籍予算、週給枠、3年累積のPSR収支やスポンサー契約をご確認いただけます。'
      },
      facilities_commercial: {
        active: 'ここが施設・興行です！スタジアムやチケット・グッズの興行計画から、練習場・スカウト施設の強化まで全部ここで操作できます！',
        calm: '施設・興行画面です。スタジアム・チケット・グッズの興行設定と、練習・スカウト設備の投資を行います。ユース育成・昇格はユースタブで管理します。',
        polite: '施設・興行では、スタジアムやチケット価格、グッズ販売の興行計画、練習施設やスカウト設備の強化を行えます。隣のユースでは育成選手の昇格を扱います。'
      },
      facilities_staff: {
        active: 'そして最後がここ、監督・指導陣です！日程を進めるには、監督1人と4部門のコーチ4人を全員そろえる必要があります！',
        calm: '監督・指導陣の画面です。カレンダー進行の前提条件として、監督1名と4部門それぞれのコーチ計4名の招聘が必須となります。',
        polite: '最後にご案内するのが監督・指導陣でございます。日程を進めるには監督1名と、オフェンス・ディフェンス・GK・フィジカルのコーチ4名を招聘していただく必要がございます。'
      },
      office: {
        active: 'ここが毎日の拠点です！日程を進めたり、次の試合や優先事項、ニュースやSNSの反応をまとめてチェックできます！',
        calm: '日々の進行拠点です。日程の進行、次戦カード、優先事項、ならびにニュース・SNSの要約をここで確認します。',
        polite: '日々の執務拠点でございます。日程進行や次戦の確認、優先事項やニュース・SNSの閲覧をこちらで行います。'
      },
      team: {
        active: 'リーグやカップ戦の順位表、日程・結果、得点ランキングや歴代記録まで全部ここでチェックできます！',
        calm: 'リーグおよびカップ戦の順位表、日程・結果、スタッツ、歴代記録と表彰履歴を閲覧する画面です。',
        polite: '参加しているリーグやカップ戦の順位表、日程・結果、選手スタッツや歴代記録をご覧いただけます。'
      },
      roster: {
        active: '所属メンバーのまとめ画面です！作戦ボードでスタメンを見たり、選手一覧からコンディションや契約を確認したりできます！',
        calm: '所属スカッドを統括する画面です。作戦ボード、選手一覧、戦術方針の3領域から編成と状態を確認します。',
        polite: '所属選手の管理画面でございます。作戦ボードでの先発構成や、選手一覧、戦術方針をご確認・調整いただけます。'
      },
      market: {
        active: '選手の獲得・売却を行う移籍の窓口です！選手市場で狙い目を探したり、ターゲット登録やオファー交渉を進められます！',
        calm: '補強および放出の交渉窓口です。選手市場の検索、獲得ターゲットの追跡、送受信オファーの処理を行います。',
        polite: '選手の獲得と放出を行う窓口でございます。選手市場の検索やターゲット登録、送受信オファーの交渉を進められます。'
      },
      facilities: {
        active: '財務・予算、施設・興行、監督・指導陣、ユースをまとめて管理する画面です！このあとすぐ、ここで監督とコーチを招聘しましょう！',
        calm: '財務・予算、施設・興行、監督・指導陣、ユースの4部門を統括します。この後の監督・コーチ招聘もこの領域で行います。',
        polite: '財務・予算、施設・興行、監督・指導陣、ユースを統括する画面でございます。まもなくこちらの監督・指導陣から体制を整えてまいります。'
      }
    };
    const entry = fallbacks[stepKey] || fallbacks.office_matchday;
    return pickByTone(sec, entry);
  }

  return {
    getTone,
    getEventDialogue,
    getOfficeBriefingAdvice,
    getTabTourStepDialogue
  };
})();
