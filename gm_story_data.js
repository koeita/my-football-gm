/**
 * GM就任ストーリー・出自（バックグラウンド）・クラブシナリオ・就任記者会見データモジュール
 * 5出自 × 7クラブシナリオ = 35パターンの掛け合わせ物語と、ニュース・SNS・受信箱・日誌・公約評価を提供する。
 */
(function (global) {
  'use strict';

  const GM_BACKGROUNDS = [
    {
      id: 'club_legend',
      name: '元クラブの象徴 OB',
      shortTitle: 'クラブOB出身',
      tagline: 'ピッチを知り尽くす元主力が、スーツに着替えて古巣へ帰還',
      effectSummary: '監督信頼度 +6 ／ 理事会評価 -3 ／ 敗戦時の現場動揺を軽減・ファン支持に強み',
      initialEffects: { boardDelta: -3, trustDelta: 6 },
      passives: {
        scoutDaysMultiplier: 1.0,
        sponsorAmountMultiplier: 1.0,
        negotiationBonus: 0,
        lossTrustMitigation: 0.25,
        fanMoodBonus: 1
      },
      secretaryGreeting: '現役時代からクラブを見守り続けてきたお立場ゆえ、スタンドからの期待は並々ならぬものがございます。',
      managerWishIntro: 'ピッチの空気を知るあなたになら、私の補強意図もすぐに伝わるはずです。',
      jobOfferPraise: '元選手ならではの現場感覚でクラブをまとめ上げた手腕'
    },
    {
      id: 'data_analyst',
      name: 'データ分析官上がり',
      shortTitle: '戦術・データ分析出身',
      tagline: '無名の原石を数値で見抜き続けてきた異端のアナリスト',
      effectSummary: '理事会評価 +2 ／ 監督信頼度 -5 ／ スカウト調査日数 -15%・ユース発掘に強み',
      initialEffects: { boardDelta: 2, trustDelta: -5 },
      passives: {
        scoutDaysMultiplier: 0.85,
        sponsorAmountMultiplier: 1.0,
        negotiationBonus: 0,
        lossTrustMitigation: 0,
        youthInsightBonus: 1
      },
      secretaryGreeting: '分析部門出身という異色の抜擢に、クラブ内外から大きな注目が集まっております。',
      managerWishIntro: '数字だけでサッカーは決まりませんが、あなたの分析が現場の助けになるなら歓迎します。',
      jobOfferPraise: '緻密なスカウトとデータ活用で戦力を底上げした実績'
    },
    {
      id: 'turnaround_exec',
      name: '企業再生・財務のプロ',
      shortTitle: '金融・経営再建出身',
      tagline: '赤字組織をいくつも立て直してきた冷徹な経営請負人',
      effectSummary: '理事会評価 +5 ／ 監督信頼度 -3 ／ スポンサー提示年額 +5%',
      initialEffects: { boardDelta: 5, trustDelta: -3 },
      passives: {
        scoutDaysMultiplier: 1.0,
        sponsorAmountMultiplier: 1.05,
        negotiationBonus: 0,
        lossTrustMitigation: 0
      },
      secretaryGreeting: '財務規律のスペシャリストをお迎えできたことで、理事会およびスポンサー各社の関心が高まっております。',
      managerWishIntro: '予算の厳しさは承知していますが、ピッチ上の競争力だけは削らないでいただきたい。',
      jobOfferPraise: '健全な財務運営と結果の両立を実現した経営手腕'
    },
    {
      id: 'super_agent',
      name: '敏腕代理人からの転身',
      shortTitle: '移籍市場・代理人出身',
      tagline: '欧州の移籍市場を裏から動かしてきた交渉のエキスパート',
      effectSummary: '初期評価 標準 ／ 移籍・契約交渉の受諾判定 +4%',
      initialEffects: { boardDelta: 0, trustDelta: 0 },
      passives: {
        scoutDaysMultiplier: 1.0,
        sponsorAmountMultiplier: 1.0,
        negotiationBonus: 0.04,
        lossTrustMitigation: 0
      },
      secretaryGreeting: '欧州各国の代理人ネットワークに精通されたご経歴に、今夏の移籍市場への期待が高まっております。',
      managerWishIntro: '市場での人脈と交渉力には大いに期待しています。ぜひ狙い通りの補強を頼みます。',
      jobOfferPraise: '移籍市場での巧みな立ち回りと交渉力'
    },
    {
      id: 'club_insider',
      name: '叩き上げの現場フロント',
      shortTitle: 'クラブ内部昇格',
      tagline: '運営・広報・スカウト補佐を歴任し、緊急事態に昇格した生え抜き職員',
      effectSummary: '理事会評価 +2 ／ 監督信頼度 +3 ／ ペナルティなしの安定バランス型',
      initialEffects: { boardDelta: 2, trustDelta: 3 },
      passives: {
        scoutDaysMultiplier: 1.0,
        sponsorAmountMultiplier: 1.0,
        negotiationBonus: 0,
        lossTrustMitigation: 0.1
      },
      secretaryGreeting: 'クラブの隅々まで熟知された方のもとで業務を進められること、心強く存じます。',
      managerWishIntro: 'これまで現場を支えてくれたあなたがトップに立ってくれて安心しました。一緒に戦っていきましょう。',
      jobOfferPraise: 'クラブ運営の土台から積み上げた確かな実務力'
    }
  ];

  const CLUB_SCENARIOS = {
    d1_title_pressure: {
      id: 'd1_title_pressure',
      label: '頂点奪還の重圧',
      shortBadge: '1部優勝争い',
      contextSummary: '前GMがタイトル奪還の重圧の末に電撃退任。潤沢な資金と引き換えに即座の結果を求められる。',
      crisisHook: '昨季の無冠を受け、前任GMはシーズン終了直後に辞表を提出した。',
      boardExpectation: '予算も施設も国内屈指だが、言い訳は一切通用しない。1年目から頂点を争う編成を完遂せよ。'
    },
    d1_euro_ambition: {
      id: 'd1_euro_ambition',
      label: '欧州定着への挑戦',
      shortBadge: '1部欧州圏',
      contextSummary: '上位の壁を破りきれない停滞期。主力の世代交代と欧州大会（ECT/EPC/ECS）常連化を託される。',
      crisisHook: '上位争いに食い込みながらも、あと一歩で強豪の壁を破れないシーズンが続いた。',
      boardExpectation: '主力の高齢化を見据えつつ、欧州コンペ出場権を確実に手にするクラブへ引き上げてほしい。'
    },
    d1_mid_rebuild: {
      id: 'd1_mid_rebuild',
      label: '停滞打破の再構築',
      shortBadge: '1部中位刷新',
      contextSummary: '毎年中位で伸び悩む現状を打破するため、理事会が長期プロジェクトの舵取りを刷新。',
      crisisHook: '降格の心配はないが、上を覗く野心も見えない。そんな停滞感に理事会がついにメスを入れた。',
      boardExpectation: '中位の殻を破る明確なカラーを打ち出し、数年以内に上位戦線へ割って入る土台を築け。'
    },
    d1_survival_fight: {
      id: 'd1_survival_fight',
      label: '残留死守の緊急任務',
      shortBadge: '1部残留争い',
      contextSummary: '限られた予算と薄い選手層で1部残留を死守する厳しい船出。1試合の重みがすべてを決める。',
      crisisHook: '昇格組・下位クラブにとって1部の壁は厚く、資金力でも戦力層でも大きく見劣りしている。',
      boardExpectation: '限られた資金を1ポンドも無駄にせず、まずは何としても1部残留の切符を掴み取ってほしい。'
    },
    lower_relegation_rebound: {
      id: 'lower_relegation_rebound',
      label: '降格からの即時復帰',
      shortBadge: '降格組・1年復帰',
      contextSummary: '昨季、上のカテゴリーから痛恨の降格。収入減と主力流出の逆風を受けながら、1年での返り咲きを託される。',
      crisisHook: '昨季の降格という現実を受け、クラブは前体制を解体。再び上の舞台へ戻るための全面刷新に踏み切った。',
      boardExpectation: '降格のショックを引きずる余裕はない。戦力の流出を最小限に抑え、1年で必ず上のカテゴリーへ戻してほしい。'
    },
    lower_promotion_push: {
      id: 'lower_promotion_push',
      label: '昇格必達の命題',
      shortBadge: '下部昇格候補',
      contextSummary: 'かつての栄光を取り戻すべく昇格を義務づけられた有力クラブ。1年での昇格が至上命題。',
      crisisHook: '本来いるべき舞台ではない。昨季の昇格失敗を受け、クラブはフロント体制を全面刷新した。',
      boardExpectation: 'サポーターもスポンサーも昇格以外の結果を望んでいない。今季中に必ず上のカテゴリーへ駆け上がれ。'
    },
    lower_grassroots_rebuild: {
      id: 'lower_grassroots_rebuild',
      label: '地域密着の再建物語',
      shortBadge: '下部再建',
      contextSummary: '限られた予算と育成環境から一歩ずつ這い上がる再建クラブ。堅実経営と発掘が生命線となる。',
      crisisHook: '財政的な制約と相次ぐ主力流出により、クラブは地域の期待に応えられず苦境にあえいでいた。',
      boardExpectation: '派手な補強は望めない。育成と堅実な市場戦略でクラブを蘇らせ、街に誇りを取り戻してほしい。'
    }
  };

  // 5出自 × 6クラブシナリオ = 30パターンの固有掛け合わせ
  const GM_STORY_MATRIX = {
    club_legend: {
      d1_title_pressure: {
        pairTitle: '王座奪還を託された古巣の象徴',
        hookSummary: 'かつての栄光を知るOBが、重圧渦巻くビッグクラブの舵を取る。',
        page1: '6月下旬、深夜の着信相手は古巣{clubName}の会長だった。前GMの電撃退任で揺れるクラブが選んだ切り札は、かつてピッチでタイトルを掲げた{gmName}。経営経験の浅さを不安視する声もある中、「勝者のDNAを取り戻せるのは君しかいない」と説得され、再びクラブの門をくぐる決意を固めた。',
        page2: '理事会室の空気は張り詰めていた。保有資金{fundsText}、主軸{aceName}を擁する戦力は申し分ないが、求められるのは{divCode}での{targetLabel}ただ一つ。会長は「スタンドは君を歓迎する。だが我々が見るのは結果だけだ」と釘を刺した。愛情と冷徹さの狭間で、新GMの戦いが始まる。',
        boardLetter: '古巣への帰還に感謝する。君の背番号を覚えているファンは多いが、フロントに求められるのは懐古ではなく{divCode}の頂点だ。{targetLabel}へ向け、妥協なき編成を期待している。',
        newsAngle: '現役時代にクラブの顔として活躍したOBの電撃就任。現場とファンの結束力は期待される一方、巨大予算を扱う経営手腕には早くも厳しい目が注がれている。',
        snsPos: '{gmName}がGMで帰ってきた！クラブの魂を知る人ならきっとタイトルを取り戻してくれる！',
        snsCrit: 'OB人気に頼った人事じゃないよな？{clubName}に必要なのは思い出じゃなく勝てるフロントだぞ。'
      },
      d1_euro_ambition: {
        pairTitle: '欧州の扉をこじ開ける元主力',
        hookSummary: 'あと一歩が届かない古巣に、現場を知るOBが勝負強さを注入する。',
        page1: '{clubName}のユニフォームを脱いで数年。欧州圏の入り口で足踏みを続ける古巣から、{gmName}のもとへGM就任の打診が届いた。フロントの机上論だけでは越えられない壁がある――そう考えた理事会が、ロッカールームの言葉を知る元主力に再起を託したのだ。',
        page2: '面談で示された目標は{divCode}での{targetLabel}。資金は{fundsText}、主軸の{aceName}を中心に戦える骨格はあるが、上位陣との差は紙一重だ。「現場の熱量を高めつつ、欧州で戦える選手層を整えてほしい」。会長の言葉に、かつての悔しさが蘇った。',
        boardLetter: 'クラブの空気を誰より知る君に、欧州定着への最後の一押しを託した。現場との信頼を強みに、{targetLabel}を現実のものにしてほしい。',
        newsAngle: '欧州大会常連化を狙うクラブが、象徴的OBをGMに抜擢。選手・監督との心理的距離の近さが停滞打破の鍵となるか注目される。',
        snsPos: '{gmName}の就任は熱すぎる！{aceName}たち主力もきっとモチベーション上がるはず。',
        snsCrit: '現場ウケは良さそうだけど、上位クラブと渡り合う補強交渉ができるのかはまだ未知数だな。'
      },
      d1_mid_rebuild: {
        pairTitle: '停滞する古巣に火を灯す帰還',
        hookSummary: '中位に甘んじる古巣の意識を変えるため、元ヒーローが立ち上がる。',
        page1: 'ここ数年、{clubName}は可もなく不可もない中位が定位置になっていた。危機感を抱いた理事会が白羽の矢を立てたのが、かつて闘志あふれるプレーで愛されたOBの{gmName}だ。「ぬるま湯の空気を変えられるのは、このクラブの誇りを知る君だ」。その一言が背中を押した。',
        page2: '提示された資金は{fundsText}、今季目標は{targetLabel}。中心選手の{aceName}を軸に上を狙うポテンシャルはあるものの、フロントとしての実績はまだ白紙だ。理事会は「情熱だけでは勝てない。冷静な編成でクラブの基準を引き上げろ」と現実的な注文を付けた。',
        boardLetter: 'クラブの基準をもう一段引き上げるために君を招いた。ファンの期待を追い風にしつつ、計画的なチーム強化を進めてほしい。',
        newsAngle: '中位脱却を目指す{clubName}がOBの{gmName}氏を招聘。クラブのアイデンティティ再構築に向けた象徴的な人事と受け止められている。',
        snsPos: 'ここ数年パッとしなかったから{gmName}の帰還は最高のニュース！クラブの空気を変えてくれ！',
        snsCrit: '人気取りのOB人事で終わらないことを祈る。ちゃんと中長期の強化プランはあるんだろうな。'
      },
      d1_survival_fight: {
        pairTitle: '崖っぷちの古巣を救う帰還',
        hookSummary: '残留争いの重圧の中、街の英雄がクラブ存続を懸けて就任する。',
        page1: '{divCode}残留という険しい現実を前に、{clubName}の首脳陣は街の象徴に助けを求めた。かつて逆境でチームを救ったOB、{gmName}である。資金も戦力も限られる火中の栗だが、「古巣が沈むのを黙って見てはいられない」と即答で引き受けた。',
        page2: '予算は{fundsText}と決して余裕はない。主力{aceName}の奮闘だけでは長いシーズンは乗り切れない。会長は「まずは{targetLabel}だ。君の存在がスタンドとピッチを一つにしてくれると信じている」と頭を下げた。背水の陣での挑戦が幕を開ける。',
        boardLetter: '苦しい状況の中で引き受けてくれたことに感謝する。クラブの団結こそ最大の武器だ。一丸となって{targetLabel}を成し遂げよう。',
        newsAngle: '残留争いが予想される中、{clubName}はOBの{gmName}氏に命運を託した。結束力で戦力差を覆せるかが最大の焦点となる。',
        snsPos: 'この苦しい時期に引き受けてくれた{gmName}には感謝しかない！絶対に1部に残ろう！',
        snsCrit: '気合いと団結だけじゃ残留できないぞ。限られた予算でしっかり戦力を補ってくれ。'
      },
      lower_relegation_rebound: {
        pairTitle: '降格の屈辱を晴らす古巣帰還',
        hookSummary: '上のカテゴリーから落ちた古巣を1年で戻すため、元主力が立ち上がる。',
        page1: '昨季の最終節、スタジアムを包んだのは降格の静寂だった。上のカテゴリーから滑り落ちた{clubName}は、揺らぐ誇りをつなぎ止める切り札として往年のOBである{gmName}を呼び戻した。「この街をこのまま沈ませるわけにはいかない」――胸の奥に火が灯った。',
        page2: '面談の席に漂うのは危機感そのものだった。保有資金{fundsText}、主軸の{aceName}をはじめ残留した戦力はカテゴリー屈指だが、降格に伴う収入減と流出の噂が絶えない。目標は{divCode}での{targetLabel}ただ一つ。「1年で戻れなければ、クラブは本当に小さくなる」。会長の言葉が重く響いた。',
        boardLetter: '降格という苦い現実の中で古巣へ戻ってくれたことに感謝する。現場とサポーターの傷を癒やす方法はただ一つ、1年での{targetLabel}を果たすことだ。',
        newsAngle: '昨季降格の痛手から再起を図るクラブが、象徴的OBを新GMに抜擢。サポーターの結束を取り戻し、1年での復帰を果たせるか注目される。',
        snsPos: '降格して落ち込んでたけど、{gmName}が帰ってきてくれたなら話は別だ！1年で必ず戻ろう！',
        snsCrit: '降格の現実を甘く見るなよ。気持ちだけじゃ{divCode}は抜け出せない、現実的な補強を見せてくれ。'
      },
      lower_promotion_push: {
        pairTitle: '古巣を本来あるべき舞台へ',
        hookSummary: '下部リーグに沈む名門を昇格へ導くため、往年の名手が帰ってきた。',
        page1: 'かつての栄光を知るサポーターにとって、{divCode}での戦いは屈辱でしかなかった。昇格を逃した直後、{clubName}は往年の主力{gmName}を新GMとして呼び戻した。「この街にふさわしい場所へ戻す」――その約束を果たすため、スーツに袖を通した。',
        page2: '保有資金は{fundsText}。主力{aceName}を軸に昇格を狙える下地はあるが、理事会の要求は{targetLabel}と明確だ。会長は「下部リーグの泥臭い戦いを勝ち抜く執念を、フロントから植え付けてほしい」と期待を込めた。',
        boardLetter: '本来の舞台へ戻るための切り札として君を迎えた。現場とサポーターの熱量を束ね、必ず{targetLabel}を果たしてほしい。',
        newsAngle: '昇格必達を掲げる{clubName}がOBの{gmName}氏をGMに据えた。クラブ再興の象徴として早くも地元メディアは大きく報じている。',
        snsPos: '{gmName}と一緒に上のリーグへ戻る物語、最高すぎる！今季こそ昇格だ！',
        snsCrit: '昇格を逃したらOBでも容赦されない世界だ。初年度からしっかり結果を出してくれよ。'
      },
      lower_grassroots_rebuild: {
        pairTitle: '街のクラブを再生させる元英雄',
        hookSummary: '財政難の古巣へOBが帰還。ゼロからの再建にすべてを懸ける。',
        page1: '資金難と主力流出に苦しむ{clubName}から、かつてチームを支えた{gmName}のもとへ悲痛な要請が届いた。華やかなオファーではない。それでも「自分を育ててくれたクラブを見捨てられない」と、再建の旗振り役を引き受けた。',
        page2: '手元の資金は{fundsText}。主軸の{aceName}を中心に若手を育てながら、まずは{divCode}で{targetLabel}を目指す地道な道のりだ。会長は「派手な約束はいらない。再び街が誇れるクラブを一緒に作ってほしい」と静かに握手を交わした。',
        boardLetter: '厳しい懐事情の中で戻ってきてくれたことに心から感謝する。焦らず、しかし着実にクラブの未来を築いていこう。',
        newsAngle: '再建途上の{clubName}がOBの{gmName}氏を新GMに迎えた。限られた資源の中で育成と団結をどう形にするかが問われる。',
        snsPos: 'お金もないのに戻ってきてくれた{gmName}を全力で応援する！ここから這い上がろう！',
        snsCrit: '気持ちは嬉しいけど本当に厳しい財政状況だ。現実的な経営手腕も頼むぞ。'
      }
    },
    data_analyst: {
      d1_title_pressure: {
        pairTitle: 'データ革命で頂点へ挑む異端児',
        hookSummary: '欧州屈指の資金力に最先端の分析を掛け合わせる大胆な賭け。',
        page1: '前GM退任後の{clubName}が選んだ後任は、欧州サッカー界を驚かせた。下部リーグで無名選手を次々発掘してきたデータ分析官、{gmName}の大抜擢である。経験不足を嘲笑う声に対し、会長は「旧来の感覚だけではライバルを出し抜けない」と断言した。',
        page2: '保有資金{fundsText}、スター選手{aceName}を擁する巨大組織で、目標は{divCode}での{targetLabel}。ただし現場には、机上の数字で勝てるのかと懐疑的な視線も残る。結果で黙らせるしかない――{gmName}は分析レポートの束を手に契約書へサインした。',
        boardLetter: '伝統あるクラブに新しい知性を持ち込むための抜擢だ。スカウトとデータで市場の歪みを突き、{targetLabel}を勝ち取ってほしい。',
        newsAngle: '強豪{clubName}がデータ分析官出身の{gmName}氏をGMに大抜擢。伝統派の現場と革新派フロントの融合が成否を分ける。',
        snsPos: '面白すぎる人選！{clubName}の資金力×データ分析とか最強の補強ができそう！',
        snsCrit: 'ビッグクラブのロッカールームはエクセルじゃ動かないぞ。現場と衝突しないか心配だ。'
      },
      d1_euro_ambition: {
        pairTitle: '市場の歪みを突く欧州戦略家',
        hookSummary: '予算差をデータと発掘力で埋め、欧州常連への突破口を開く。',
        page1: '上位勢に資金力で劣る{clubName}が欧州圏定着へ向け打ち出した秘策が、データ分析官{gmName}のGM登用だった。過小評価された才能を見抜く独自の指標が、オーナー陣の目に留まったのだ。',
        page2: '手元の資金は{fundsText}、主軸の{aceName}を活かす適材適所の補強が鍵を握る。目標は{divCode}での{targetLabel}。「ビッグクラブと同じ土俵で金を使うな。一歩先を読むスカウト網で勝て」という会長の指示は、まさに{gmName}の土俵だった。',
        boardLetter: '資金の差を知恵で埋めるのが君の役割だ。効率的なスカウトと育成で、{targetLabel}を実現してほしい。',
        newsAngle: '欧州出場権を狙う{clubName}が分析畑の{gmName}氏を招聘。データ主導のスマートな補強路線への転換が鮮明となった。',
        snsPos: '理にかなった人選だ！コスパ抜群の掘り出し物をガンガン見つけてくれ！',
        snsCrit: 'データ重視はいいけど、監督の戦術や選手との信頼関係もちゃんと大事にしてくれよな。'
      },
      d1_mid_rebuild: {
        pairTitle: '中位の殻を破るデータ改革',
        hookSummary: '感覚頼りの補強を刷新し、合理的プロジェクトで上位を窺う。',
        page1: '長年の中位停滞に悩む{clubName}は、これまでの人脈頼みの編成を改める決断を下した。新GMに招かれたのは、データ分析で頭角を現した{gmName}。感覚ではなく根拠でクラブを作り直す実験が始まる。',
        page2: '予算{fundsText}、主軸{aceName}を軸に今季目標は{targetLabel}。現場のベテラン勢からは戸惑いの声もあるが、理事会は全面支援を約束した。「まずはスカウトと育成の精度で他クラブを引き離してくれ」。明確なミッションが与えられた。',
        boardLetter: 'クラブの強化方針を近代化するプロジェクトを君に託す。データとスカウトの力で、中位の壁を突き破ってほしい。',
        newsAngle: '停滞打破を図る{clubName}がデータ分析官出身の{gmName}氏を新GMに任命。補強と育成の抜本的な近代化を目指す。',
        snsPos: 'こういう先進的なフロント改革を待ってた！若手の発掘が楽しみすぎる！',
        snsCrit: '理屈っぽくて現場がギスギスしなきゃいいけど。まずは結果を残して納得させてくれ。'
      },
      d1_survival_fight: {
        pairTitle: '最小予算で奇跡を起こす分析眼',
        hookSummary: '資金力のハンデをデータスカウトで覆し、1部残留へ導く。',
        page1: '予算規模で圧倒的不利に立たされる{clubName}にとって、正攻法では{divCode}残留は遠い。理事会が選んだ活路は、低コストで実力者を発掘してきた分析官{gmName}の抜擢だった。',
        page2: '保有資金は{fundsText}。主力{aceName}の負担を減らすためにも、市場に眠る掘り出し物の発掘が不可欠だ。「大金は出せない。だが1勝をもたらす隠れた才能を君の目で見つけてくれ」。目標である{targetLabel}へ向け、緻密な計算が始まる。',
        boardLetter: '予算の少なさを言い訳にしないための人選だ。的確なスカウトと編成で、必ず{targetLabel}を果たしてほしい。',
        newsAngle: '残留争いが必至の{clubName}はデータ派の{gmName}氏に活路を求めた。限られた資金でどこまで戦力を底上げできるかが焦点だ。',
        snsPos: 'お金がないクラブほどデータ分析が効くはず！隠れた実力者を獲ってきてくれ！',
        snsCrit: 'データで掘り出し物を探す時間があるのか？残留争いは泥臭い即戦力も必要だぞ。'
      },
      lower_relegation_rebound: {
        pairTitle: '降格の敗因を解体する再設計',
        hookSummary: '感覚任せの運営で降格したクラブに、データ分析官が合理的な復帰計画を持ち込む。',
        page1: '昨季、上のカテゴリーから降格した{clubName}の敗因は明確だった――場当たり的な補強と戦術の迷走だ。同じ過ちを断ち切るため、理事会はデータ分析官出身の{gmName}にクラブ再建の全権を委ねる決断を下した。',
        page2: '提示された資金は{fundsText}、目標は{divCode}での{targetLabel}。中心選手の{aceName}を軸に戦える戦力はあるが、降格後の移籍市場は高給選手の整理と的確な補充が鍵を握る。「感情ではなく根拠で動け。1年で上の舞台へ戻る設計図を描いてくれ」。冷静な頭脳戦の幕が上がった。',
        boardLetter: '降格の教訓を活かし、感情論を排した合理的な編成体制を築くために君を招いた。データとスカウトの力で、1年での{targetLabel}を確実に仕留めてほしい。',
        newsAngle: '降格のショックから脱するため、クラブはデータ分析出身の新GMを招聘。降格組特有の編成難題を合理的な手法で解けるかが焦点だ。',
        snsPos: '昨季みたいな行き当たりばったりの補強はもう懲り懲り。{gmName}の緻密な再設計に期待する！',
        snsCrit: '降格直後のタフな{divCode}で机上のデータだけで戦えるのか？まずは結果で証明してほしい。'
      },
      lower_promotion_push: {
        pairTitle: '緻密な設計図で昇格を射抜く',
        hookSummary: '下部リーグの混沌をデータで制し、確実な昇格シナリオを描く。',
        page1: '過密日程とフィジカル戦が続く{divCode}で、昨季あと一歩届かなかった{clubName}。運任せの昇格争いから脱却するため、分析官{gmName}を新GMとして迎え入れた。',
        page2: '資金は{fundsText}、主軸{aceName}を中心に戦力は整いつつある。目標は{targetLabel}。「勢いだけで勝てるリーグではない。スカウトと編成の精度で確実に昇格圏を掴め」。会長の言葉に頷き、新たな設計図を広げた。',
        boardLetter: '昇格を確実なものにするため、合理的な編成体制を築いてほしい。{targetLabel}へ向けた的確な判断を期待している。',
        newsAngle: '昇格候補{clubName}が分析出身の{gmName}氏を起用。感覚に頼らない戦略的な補強とチーム作りに注目が集まる。',
        snsPos: '緻密な編成で昇格を決めるなんてカッコいい！スカウトの働きに期待！',
        snsCrit: '下部リーグはデータ通りにいかない泥試合も多いぞ。現場との連携をうまくやってくれ。'
      },
      lower_grassroots_rebuild: {
        pairTitle: '原石発掘で蘇る地域クラブ',
        hookSummary: 'ゼロからの再建にデータの光を当て、育成と発掘で這い上がる。',
        page1: '資金も知名度も乏しい{clubName}が生き残る道は、他クラブが見落とす原石を誰より早く見つけることだけだった。その切り札として、下部リーグ分析で名を知られた{gmName}が新GMに招かれた。',
        page2: '保有資金は{fundsText}。主軸の{aceName}と共に戦う若手とフリー選手の選別がすべてを決める。「まずは{targetLabel}。そして数年後に売れる選手、戦える選手を育ててくれ」。小さな会議室で、長い再建物語の1ページ目が開かれた。',
        boardLetter: '限られた資源を最大限に活かす知恵を君に求めている。発掘と育成を武器に、着実に{targetLabel}を目指してほしい。',
        newsAngle: '再建期の{clubName}がデータ分析官出身の{gmName}氏を招聘。無名選手の育成と発掘を軸にした長期再建へ舵を切る。',
        snsPos: 'うちみたいなクラブには最高のGMタイプ！無名の逸材をどんどん発掘してくれ！',
        snsCrit: '理想は高いけど、現場の選手たちをちゃんと納得させられるかが見ものだな。'
      }
    },
    turnaround_exec: {
      d1_title_pressure: {
        pairTitle: '巨大クラブを引き締める再生請負人',
        hookSummary: '放漫な支出に歯止めをかけ、盤石の財務で王座を狙う。',
        page1: '巨額投資の果てに前GMが去った{clubName}。オーナーが次に選んだのはサッカー界の常識にとらわれない企業再生のプロ、{gmName}だった。圧倒的な商業力と財務規律を武器に、持続可能な常勝軍団を作る命題が下された。',
        page2: '保有資金は{fundsText}、看板選手{aceName}の年俸を含め人件費管理はシビアだ。それでも目標は{divCode}での{targetLabel}。「スポンサー価値を最大化し、勝てる予算を自ら生み出せ」。冷徹な数字の裏で、頂点への算段はすでに始まっている。',
        boardLetter: '巨額の予算を預けるに足る規律と商業感覚を見込んで招聘した。財務の健全性と{targetLabel}の両立を成し遂げてほしい。',
        newsAngle: '強豪{clubName}が金融・再生畑の{gmName}氏をGMに迎えた。商業収入の拡大と人件費の最適化による新たな強豪モデルの構築を目指す。',
        snsPos: 'スポンサー交渉が強くなりそう！稼いだ資金でしっかり大物も獲ってくれよ！',
        snsCrit: 'サッカークラブは一般企業じゃないぞ。コストカットばっかりして戦力を落とすなよ！'
      },
      d1_euro_ambition: {
        pairTitle: '稼ぐ力で上位の壁を砕く経営者',
        hookSummary: '商業と財務を底上げし、欧州強豪と張り合える土台を作る。',
        page1: '欧州の舞台で上位陣と渡り合うには、ピッチ外で稼ぐ力が不可欠だった。{clubName}の理事会は企業再生の実績を持つ{gmName}を新GMに迎え、収益構造からの抜本強化に踏み切った。',
        page2: '資金{fundsText}、主軸の{aceName}を擁するチームに求められるのは{divCode}での{targetLabel}。会長は「スポンサー契約と興行でクラブの器を広げ、その利益をピッチへ還元してくれ」と明確な指針を示した。',
        boardLetter: 'クラブの収益力を一段階引き上げ、欧州で戦い続けられる財務基盤を築いてほしい。{targetLabel}の達成を期待している。',
        newsAngle: '欧州定着を狙う{clubName}が経営再建のプロ{gmName}氏を登用。商業面の強化から戦力拡充へ繋げる手腕に注目が集まる。',
        snsPos: '興行やスポンサーが伸びれば移籍予算も増える！堅実な成長に期待してる！',
        snsCrit: '帳簿の黒字だけじゃファンは喜ばない。ピッチで勝つための投資もケチらないでくれ。'
      },
      d1_mid_rebuild: {
        pairTitle: '堅実経営で中位から抜け出す一手',
        hookSummary: '無駄を削ぎ落とし、稼ぐクラブへ変革する経営手腕。',
        page1: '伸び悩む収益と中途半端な投資が続いていた{clubName}。オーナーは経営体質を一新するため、金融界で数々の組織を立て直してきた{gmName}に全権を委ねた。',
        page2: '保有資金は{fundsText}、主力{aceName}を中心に今季の目標は{targetLabel}。現場は締め付けを警戒しているが、無駄を省いてこそ勝負どころで投資できる。{gmName}は冷静にクラブの決算書をめくった。',
        boardLetter: '財務規律の確立と中長期の成長戦略を君に託す。健全な経営の先に{targetLabel}とその先の飛躍がある。',
        newsAngle: '経営体質の刷新を図る{clubName}が企業再生のプロ{gmName}氏を招聘。スポンサー獲得や人件費適正化での成果が期待される。',
        snsPos: '行き当たりばったりの補強より、ちゃんと経営できる人がトップの方が安心できる。',
        snsCrit: '財務のプロか……主力売却ばっかりの「売り専クラブ」にならないことを願うよ。'
      },
      d1_survival_fight: {
        pairTitle: '赤字危機と降格を同時に防ぐ盾',
        hookSummary: '厳しい予算制約の中で1ポンドを活かし、1部残留を死守する。',
        page1: '1部の荒波の中で、無理な投資は即座にクラブの破綻を意味する。{clubName}の理事会が選んだのは、修羅場の財務を何度も乗り切ってきた再生のプロ、{gmName}だった。',
        page2: '手元の資金は{fundsText}。主力{aceName}の引き留めと的確な補強を両立しながら、目標は{targetLabel}。会長は「クラブを潰さずに1部へ残す。この難題を解けるのは君しかいない」と託した。',
        boardLetter: '財政リスクを抑えながら{divCode}残留を勝ち取る極めて難しい任務だ。君の冷静な判断力と交渉力に懸けている。',
        newsAngle: '厳しい予算で残留を争う{clubName}が財務畑の{gmName}氏を抜擢。規律ある資金運用で残留ラインを突破できるかが鍵となる。',
        snsPos: '身の丈に合った経営でしぶとく生き残ろう！スポンサー収入の底上げに期待！',
        snsCrit: '赤字回避も大事だけど、補強をケチって降格したら元も子もないぞ！'
      },
      lower_relegation_rebound: {
        pairTitle: '降格ショックを乗り越える経営再建',
        hookSummary: '放映権収入が急減した降格クラブを、財務のプロが立て直しながら即時復帰へ導く。',
        page1: '降格がもたらす最大の危機は、順位表よりも財務諸表に表れる。上のカテゴリーからの転落で収入が激減した{clubName}は、経営破綻のリスクを断ちつつ1年での復帰を目指すため、企業再生のプロである{gmName}を新GMに迎えた。',
        page2: '手元の資金は{fundsText}、主軸の{aceName}を擁する陣容の維持コストは決して軽くない。だが目標は妥協なしの{targetLabel}だ。「出血を止めながら勝てる編成を作れるのは君だけだ」。会長から渡された収支計画書には、1年以内の復帰が絶対条件として刻まれていた。',
        boardLetter: '降格に伴う収入減と戦力維持の板挟みという極めて難しい局面だ。君の財務規律と経営手腕でクラブを守り抜き、必ず1年で{targetLabel}を成し遂げてほしい。',
        newsAngle: '降格後の財政調整と即時復帰という二兎を追うため、財務の専門家をGMに起用。高給選手の整理と補強のバランスが最大の焦点となる。',
        snsPos: '降格して一番怖いのはそのまま財政破綻すること。{gmName}に経営を立て直してもらいながら1年で戻ろう！',
        snsCrit: '黒字化ばかり優先して主力を全部売られたら昇格なんて無理だぞ。勝負どころではしっかり投資してくれ。'
      },
      lower_promotion_push: {
        pairTitle: '万全の財務で昇格戦線を制す',
        hookSummary: '商業力と規律でライバルを圧倒し、昇格後の1部も見据える。',
        page1: '昇格を急ぐあまり財務を傷めるクラブは多い。{clubName}は過去の過ちを繰り返さぬよう、経営再建の実績を持つ{gmName}を新GMに迎え、盤石の体制で{divCode}制覇へ挑む決断を下した。',
        page2: '資金は{fundsText}、中心選手の{aceName}を軸に昇格を狙う布陣。目標は{targetLabel}。「昇格して終わりではない。上のカテゴリーでも戦える経営基盤を今から作ってほしい」と会長は語った。',
        boardLetter: '昇格とその先の定着を見据えたクラブ運営を君に任せる。商業・財務の両面からチームを押し上げ、{targetLabel}を達成せよ。',
        newsAngle: '昇格候補{clubName}が経営再建のプロ{gmName}氏を招聘。収益力を武器に安定した昇格プロジェクトを推し進める構えだ。',
        snsPos: '昇格したあとも生き残れるクラブにしてくれそう！まずは今季しっかり昇格だ！',
        snsCrit: '将来の話よりまずは今季の昇格が絶対条件だぞ。必要な補強にはちゃんと金を出してくれ。'
      },
      lower_grassroots_rebuild: {
        pairTitle: '破綻寸前の街のクラブを立て直す',
        hookSummary: '冷徹な財務再建から始まり、地域に愛される黒字クラブへ導く。',
        page1: '慢性的な赤字とスポンサー離れで存続すら危ぶまれた{clubName}。最後の切り札として招かれたのが、数々の組織を蘇らせてきた企業再生のプロ、{gmName}だった。',
        page2: '保有資金はわずか{fundsText}。主軸{aceName}を軸に戦いつつ、まずは興行とスポンサーの再建が急務だ。目標は{targetLabel}。数字の羅列の奥にある街の誇りを守るため、再建のメスを入れる。',
        boardLetter: 'クラブの未来を繋ぐための抜擢だ。まずは財務の出血を止め、持続可能な運営の中で{targetLabel}を掴み取ってほしい。',
        newsAngle: '財政難に苦しむ{clubName}が企業再生の専門家{gmName}氏をGMに迎えた。スポンサー収入回復と堅実な編成が再建の第一歩となる。',
        snsPos: 'クラブが潰れたら終わりだからな。財務のプロが来てくれたのは本当に頼もしい！',
        snsCrit: '再建は応援するけど、せめて主力選手だけは安く売り払わないでくれよ……。'
      }
    },
    super_agent: {
      d1_title_pressure: {
        pairTitle: '移籍市場を制す電撃の切り札',
        hookSummary: '欧州中の人脈を駆使し、ビッグクラブに銀河級の補強をもたらす。',
        page1: '前GM退任後、{clubName}が放った最大のサプライズは、欧州移籍市場を裏から動かしてきた敏腕代理人{gmName}のGM就任だった。獲りたい選手を確実に獲る――オーナーの野心がそのまま人事に表れた形だ。',
        page2: '保有資金は{fundsText}、主軸{aceName}に加えさらなる大物獲得の噂が飛び交う。目標は{divCode}での{targetLabel}。「君の人脈と交渉術でライバルから主役を奪い取れ」。市場のルールを知り尽くす男の腕の見せどころだ。',
        boardLetter: '移籍市場での圧倒的な交渉力を買い、君を迎えた。必要なピースを確実に揃え、{targetLabel}を実現してほしい。',
        newsAngle: 'ビッグクラブ{clubName}が元敏腕代理人{gmName}氏をGMに迎えた。今夏の移籍市場で大型補強を仕掛ける公算が大きいとみられる。',
        snsPos: '元敏腕代理人がGMとか移籍市場が楽しみすぎる！大物ストライカー連れてきてくれ！',
        snsCrit: '派手な補強ばかりでチームバランスや給与構造が崩れないかだけ心配だな。'
      },
      d1_euro_ambition: {
        pairTitle: '交渉術で強豪の牙城を崩す',
        hookSummary: '巧妙な市場立ち回りで欧州クラスの戦力を集め、上位へ食い込む。',
        page1: 'メガクラブと同じ金額は積めなくとも、交渉の駆け引きで上回ることはできる。欧州圏定着を目指す{clubName}が選んだのは、市場の駆け引きを知り尽くす元代理人{gmName}だった。',
        page2: '手元の資金は{fundsText}、主力{aceName}を支える実力者をいかに好条件で口説き落とすかが鍵となる。目標は{divCode}での{targetLabel}。「移籍市場の勝者になれば、順位表でも上に立てる」。会長の期待は明快だった。',
        boardLetter: '上位クラブとの資金差を交渉力と人脈で埋めてほしい。市場を味方につけ、{targetLabel}を勝ち取ることを期待している。',
        newsAngle: '欧州大会定着を目指す{clubName}が元代理人の{gmName}氏を新GMに起用。難航しがちな主力引き留めと的確な補強に期待が懸かる。',
        snsPos: '交渉上手なGMは心強い！{aceName}の契約延長も安心してお任せできそう！',
        snsCrit: '代理人時代のコネ補強ばっかりにならないように、本当にチームに合う選手を獲ってくれよ。'
      },
      d1_mid_rebuild: {
        pairTitle: '市場の仕掛け人が中位を揺さぶる',
        hookSummary: '巧妙な売買サイクルで戦力を刷新し、中位の常識を覆す。',
        page1: '毎年似た顔ぶれで中位に留まる{clubName}に風穴を開けるべく、理事会は移籍市場の仕掛け人{gmName}を新GMに招聘した。代理人の立場からフロント側へ転身した異例の挑戦だ。',
        page2: '保有資金は{fundsText}、主軸の{aceName}の周囲をどう入れ替えるかが腕の見せどころ。目標は{targetLabel}。「売るべき選手を高く売り、狙った獲物を逃さず獲れ」。交渉テーブルこそが戦場となる。',
        boardLetter: '停滞したチーム構成に新風を吹き込むため、市場に精通した君を招いた。巧みな編成で{targetLabel}の先を目指してほしい。',
        newsAngle: '刷新を図る{clubName}が元敏腕代理人の{gmName}氏を登用。積極的な選手売買によるチーム変革が予想される。',
        snsPos: '市場をかき回してくれそうな面白いGM！夏ウィンドウの動きに大注目だ！',
        snsCrit: '選手がコロコロ入れ替わりすぎて連携がボロボロにならないかちょっと不安。'
      },
      d1_survival_fight: {
        pairTitle: '土壇場の交渉で残留戦力を集める',
        hookSummary: 'ローンやフリー獲得を駆使し、限られた予算で残留軍団を編成。',
        page1: '1部残留を争う{clubName}には大物へ払う資金がない。ならばフリー選手や上位クラブの控えを口説き落とす交渉力が必要だ――理事会は元代理人{gmName}にその切り札を託した。',
        page2: '資金は{fundsText}。主力{aceName}を孤立させないためにも、即戦力のレンタルや掘り出し物の契約交渉が命運を分ける。「厳しい条件でも選手を納得させるのが君の武器だ」。目標である{targetLabel}へ向け、電話が鳴り止まない夏が始まる。',
        boardLetter: '限られた条件で最大戦力を集める交渉力こそ、今季の残留に不可欠だ。{targetLabel}へ向け全力で市場を動かしてほしい。',
        newsAngle: '残留争いに挑む{clubName}は元代理人{gmName}氏をGMに任命。フリー移籍やローン交渉での巧みな立ち回りが生命線となる。',
        snsPos: '予算が少なくても交渉力があれば実力者を呼べるはず！ローン補強とか期待してる！',
        snsCrit: '寄せ集めの短期補強ばっかりだと団結できるのか？監督とよく相談してくれよな。'
      },
      lower_relegation_rebound: {
        pairTitle: '降格組の流出危機を逆手に取る交渉術',
        hookSummary: '主力引き抜きが相次ぐ降格直後の夏、元敏腕代理人が市場を制して1年復帰を狙う。',
        page1: '上のカテゴリーから降格した直後のクラブは、移籍市場の格好の標的になる。主力引き抜きの打診が殺到する中、{clubName}は守勢に回るのをやめ、市場の裏表を知り尽くす元敏腕代理人{gmName}を新GMに据えた。',
        page2: '保有資金は{fundsText}。主軸の{aceName}を残すか、高値で売却して複数ポジションを刷新するか――すべての判断が{divCode}での{targetLabel}に直結する。「流出を恐れず、むしろ今夏の市場で一段強いスカッドを組んでくれ」。激しい交渉戦が今始まる。',
        boardLetter: '降格直後の厳しい移籍市場を制するには、君の交渉力と人脈が不可欠だ。的確な引き留めと補強で、1年での{targetLabel}を確実に掴み取ってほしい。',
        newsAngle: '降格による主力流出が懸念される中、元代理人のGM就任は異例の攻め手。売却益を活かした電撃補強で即時復帰を狙う構えだ。',
        snsPos: '降格組だからって買い叩かれるのはごめんだ！{gmName}の交渉力でむしろ最強のスカッドを作ってくれ！',
        snsCrit: '選手の入れ替えが激しくなりすぎるとチームがバラバラになるぞ。芯になる選手はしっかり残してほしい。'
      },
      lower_promotion_push: {
        pairTitle: '市場のコネクションで昇格を決める',
        hookSummary: '上のカテゴリーから実力者を口説き落とし、一気に昇格へ導く。',
        page1: '{divCode}から一気に駆け上がるには、カテゴリーを超えた実力者を口説き落とす手腕がいる。昇格必達を掲げる{clubName}は、元敏腕代理人{gmName}をGMとして迎え入れた。',
        page2: '保有資金{fundsText}、主軸{aceName}を中心に昇格候補の一角を占める戦力。目標は{targetLabel}。「上のリーグでくすぶっている実力者を、君の口説き文句でここへ連れてきてくれ」。市場のネットワークが火を噴く。',
        boardLetter: '昇格の決め手となる補強を託すために君を迎えた。交渉力を存分に発揮し、必ず{targetLabel}を成し遂げてほしい。',
        newsAngle: '昇格を目指す{clubName}が元代理人{gmName}氏を新GMに据えた。カテゴリー屈指の補強を実現できるか注目されている。',
        snsPos: '上のリーグからすごい選手を口説いてきそう！一気に昇格決めよう！',
        snsCrit: '高い週給で選手を連れてきて財政がパンクしないようにだけは気をつけてくれよ。'
      },
      lower_grassroots_rebuild: {
        pairTitle: '逆境のクラブに市場の風を吹かす',
        hookSummary: '豊富な人脈で無所属の逸材を集め、再建クラブに息吹を与える。',
        page1: '華やかな欧州トップ市場を知り尽くした元代理人{gmName}が、あえて選んだ新天地は再建途上の{clubName}だった。ゼロから自分の手でクラブを押し上げたいという野心と、クラブの切実な要請が合致したのだ。',
        page2: '資金は{fundsText}。主力{aceName}を軸に、無所属選手や若手有望株を好条件でまとめ上げる手腕が問われる。目標は{targetLabel}。人脈の広さを武器に、街のクラブを蘇らせる戦いが始まる。',
        boardLetter: '君の持つ広い人脈と交渉力は、我々のような再建クラブにとって何よりの財産だ。知恵を絞り、{targetLabel}を目指してほしい。',
        newsAngle: '再建期の{clubName}に元代理人{gmName}氏が電撃就任。限られた資金でも質の高い選手を引き寄せられるかが注目される。',
        snsPos: 'うちみたいなクラブに敏腕代理人が来てくれるとは！掘り出し物の獲得に期待！',
        snsCrit: 'すぐステップアップして出ていかないで、ちゃんとクラブの土台を作ってくれよな。'
      }
    },
    club_insider: {
      d1_title_pressure: {
        pairTitle: '激震のビッグクラブを支える生え抜き',
        hookSummary: '前GM電撃退任の混乱を収め、クラブを知り尽くす実務家が頂点へ挑む。',
        page1: '前GMの突然の辞任で揺れる{clubName}。外部からの派手な招聘ではなく、理事会が最終的に信頼を寄せたのは、広報・スカウト補佐・運営を歴任してきた生え抜き職員{gmName}の内部昇格だった。',
        page2: '資金は{fundsText}、主軸の{aceName}をはじめタレントは揃っている。求められるのは{divCode}での{targetLabel}。「クラブの文化も弱点も一番知っているのは君だ。混乱を収め、頂点へ導いてくれ」。静かな覚悟で重責を引き受けた。',
        boardLetter: 'クラブへの忠誠とこれまでの実務力を評価し、最高責任者の座を託した。組織を一つに束ね、{targetLabel}を達成してほしい。',
        newsAngle: '前GM退任を受け、{clubName}は内部昇格で{gmName}氏を新GMに任命。組織の継続性と現場との安定感を重視した手堅い選択と評される。',
        snsPos: '裏方としてずっとクラブを支えてくれた{gmName}なら信頼できる！落ち着いて王座を狙おう！',
        snsCrit: '手堅いけど少し地味かな？ビッグクラブ同士の激しい補強合戦で押し負けないでくれよ。'
      },
      d1_euro_ambition: {
        pairTitle: '積み上げた実務力で欧州の常連へ',
        hookSummary: 'クラブの隅々を知る叩き上げが、堅実な積み上げで上位の壁を越える。',
        page1: '長年にわたり{clubName}の強化部門を陰から支えてきた{gmName}。欧州定着へ向けた新フェーズの舵取り役として、理事会満場一致でGM昇格が決まった。',
        page2: '保有資金は{fundsText}、主軸{aceName}とも気心は知れている。目標は{divCode}での{targetLabel}。「派手さはいらない。これまで積み上げてきたクラブの強みを逃さず、確実に欧州切符を掴み取ってほしい」。堅実な一歩が踏み出された。',
        boardLetter: '長年の貢献と確かな実務力に全幅の信頼を置いている。現場・フロント一体となって{targetLabel}を実現しよう。',
        newsAngle: '欧州出場権を狙う{clubName}がフロント生え抜きの{gmName}氏をGMへ昇格させた。既存路線の継承と着実な上積みを目指す。',
        snsPos: 'クラブのことを全部わかっている人がGMになってくれて安心感がすごい！',
        snsCrit: '悪くないけど、これまでの延長線上だけで上位の壁を越えられるかが見せどころだな。'
      },
      d1_mid_rebuild: {
        pairTitle: '内側からクラブを革新する昇格',
        hookSummary: '現場の課題を誰より知る職員が、自らの手で停滞の壁を打ち破る。',
        page1: '{clubName}の事務局で長年働いてきた{gmName}は、クラブがなぜ中位から抜け出せないのかを誰より間近で見てきた。体制刷新の節目に、ついに自らがトップとして改革を主導する機会が巡ってきた。',
        page2: '資金{fundsText}、主軸の{aceName}を擁して目指すのは{targetLabel}。会長は「外からの借り物ではなく、我々自身の力で変わるときだ。君が温めてきた改善策を実行に移してくれ」と背中を押した。',
        boardLetter: 'クラブの課題を最もよく知る君に、刷新の舵取りを任せる。安定感と新しい挑戦のバランスを取り、{targetLabel}を目指してほしい。',
        newsAngle: '{clubName}は内部昇格で{gmName}氏を新GMに据えた。クラブ内部の課題意識を活かした着実な改革に期待が寄せられている。',
        snsPos: 'ずっと現場を支えてきた人の昇格は素直に応援したい！中位から一歩上へ行こう！',
        snsCrit: '身内びいきの現状維持にならず、変えるべきところは思い切って変えてくれよ。'
      },
      d1_survival_fight: {
        pairTitle: '苦楽を共にしたフロントの結束',
        hookSummary: 'クラブを知り尽くす生え抜きが、全員一丸の総力戦で1部残留に挑む。',
        page1: '厳しい1部残留争いを前に、{clubName}は外部に頼らず、クラブの酸いも甘いも知る叩き上げ職員{gmName}を新GMに据えた。誰よりこのクラブの痛みを知る人物に、すべてを託す決断だった。',
        page2: '保有資金は{fundsText}。主力{aceName}をはじめスタッフ全員と培ってきた信頼関係が最大の武器だ。目標は{targetLabel}。「迷う暇はない。クラブ全員の力を一つにして、この1年を戦い抜こう」。静かに決意を固めた。',
        boardLetter: '厳しい戦いに向け、最も信頼できる君に指揮を委ねた。フロントと現場の強い結束で必ず{targetLabel}を勝ち取ろう。',
        newsAngle: '1部残留を懸けたシーズンに向け、{clubName}は内部昇格の{gmName}氏に舵取りを託した。揺るぎない一体感が武器となる。',
        snsPos: 'クラブ愛と実務力のある{gmName}なら安心だ！全員一丸で残留を掴み取ろう！',
        snsCrit: '結束力は大事だけど、1部の厳しい市場でどれだけ勝負手を打てるかが鍵だな。'
      },
      lower_relegation_rebound: {
        pairTitle: '降格の悔しさを胸に、生え抜きの再起',
        hookSummary: '降格の瞬間をクラブの内側で見届けた実務家が、1年復帰の重責を引き受ける。',
        page1: '昨季の降格が決まった夜、誰もいなくなったクラブハウスで最後まで後片付けをしていたのが{gmName}だった。外部からの大物招聘ではなく、この悔しさを誰よりも知る生え抜き職員に再起を託す――それが理事会の選んだ答えだった。',
        page2: '保有資金は{fundsText}、主軸の{aceName}をはじめ、雪辱を誓う選手たちはまだここにいる。目標は{divCode}での{targetLabel}。「降格の痛みを忘れない君だからこそ、地に足のついた再建ができるはずだ」。静かな決意を胸に、1年での帰還へ向けた戦いが始まる。',
        boardLetter: '昨季の降格という苦難をクラブの内側から支え続けてくれたことに感謝する。この悔しさを原動力に変え、必ず1年で{targetLabel}を成し遂げよう。',
        newsAngle: '降格の衝撃を受けたクラブが、内部昇格による結束路線を選択。クラブ事情を熟知する新GMのもと、1年での即時復帰を目指す。',
        snsPos: '降格の悔しさを一番分かっている{gmName}になら任せられる。クラブ一丸で1年で戻ろう！',
        snsCrit: '内部昇格で本当に空気を変えられるのか？降格の傷を断ち切るだけの思い切った決断を見せてくれ。'
      },
      lower_promotion_push: {
        pairTitle: '悲願の昇格へ、叩き上げの決断',
        hookSummary: '昇格を逃した悔しさを一番知る内部昇格GMが、悲願達成へ挑む。',
        page1: '昨季、目の前で昇格を逃した悔しさをフロントの末席で噛みしめた{gmName}。その涙と地道な働きを見ていた理事会は、再挑戦の指揮官として{gmName}をGMへ抜擢した。',
        page2: '資金は{fundsText}、主軸{aceName}を筆頭に昇格への準備は整いつつある。目標は{targetLabel}。「去年の忘れ物を取りに行こう。現場もスタッフも、君ならついてくる」。雪辱のシーズンが幕を開ける。',
        boardLetter: '昨年の悔しさを最も知る君だからこそ、今季の重みを理解しているはずだ。クラブ一丸となって{targetLabel}を果たしてほしい。',
        newsAngle: '昇格必達を掲げる{clubName}が叩き上げの{gmName}氏をGMへ昇格。昨季の反省を活かした堅実なリベンジに挑む。',
        snsPos: '去年の悔しさを一緒に味わった{gmName}だからこそ応援できる！今季こそ昇格だ！',
        snsCrit: '手堅い運営はいいけど、勝負どころの補強ではしっかりアクセルを踏んでくれよ。'
      },
      lower_grassroots_rebuild: {
        pairTitle: '街とクラブを守り抜く生え抜き',
        hookSummary: '最も苦しい時期を支え続けた職員が、クラブ再建の先頭に立つ。',
        page1: '人が去っていく苦しい時代にも、{clubName}の事務所に残り続けた{gmName}。前任者の退任を受け、「このクラブを次に繋げられるのは君しかいない」とGMの重責を託された。',
        page2: '手元の資金は{fundsText}。主軸の{aceName}やアカデミーの若者たちと歩む地道な再建だ。目標は{targetLabel}。派手な魔法はなくとも、一つひとつの仕事を丁寧に積み上げれば必ず道は開ける。',
        boardLetter: '最も苦しい時期にクラブを支え続けてくれたことに感謝する。君の誠実な仕事ぶりで、まずは{targetLabel}を着実に掴み取ってほしい。',
        newsAngle: '再建途上の{clubName}がクラブ職員出身の{gmName}氏を新GMに任命。地域と現場に寄り添った堅実な再出発となる。',
        snsPos: '苦しい時に残ってくれた{gmName}がGMになってくれて本当に嬉しい！一歩ずつ行こう！',
        snsCrit: '誠実なのは伝わる。だからこそ、厳しい決断が必要な場面でも逃げずに舵を取ってくれ。'
      }
    }
  };

  // 就任記者会見（3問 × 3択）
  const GM_PRESS_CONFERENCE_QUESTIONS = [
    {
      id: 'q1_transfer',
      field: 'pledgeTransfer',
      mediaName: 'デイリー・フットボール',
      reporterLabel: '移籍市場担当記者',
      questionTemplate: '{gmName}新GM、ご就任おめでとうございます。{clubName}の補強・編成方針について、最初にどのような舵取りを描いていますか？',
      options: [
        {
          value: 'win_now',
          orbLabel: '即戦力補強',
          stance: '即戦力重視',
          icon: 'bolt',
          intent: '今夏の市場で実績ある即戦力を獲りにいき、最短距離でチーム力を引き上げる姿勢を打ち出す。',
          label: '結果で応える。今夏の市場で勝てる即戦力を確実に整える',
          sub: '公約：即戦力補強',
          pledgeLabel: '即戦力重視',
          quote: '勝てる戦力を市場で確実に整える',
          tone: 'bold',
          reactionTag: '場内どよめく',
          boardDelta: 1,
          trustDelta: 2,
          reaction: '最前列からシャッター音が重なり、記者陣が一斉にキーボードを叩き始めた。「今夏の市場で大きく動く構えだ」と速報が走る。'
        },
        {
          value: 'youth_project',
          orbLabel: '若手育成',
          stance: '若手・育成路線',
          icon: 'sprout',
          intent: '派手な大型補強を抑え、若手発掘とアカデミー昇格をクラブの柱に据える長期路線を示す。',
          label: '目先の派手さより、若手発掘とアカデミーでクラブの未来を築く',
          sub: '公約：育成路線',
          pledgeLabel: '若手・育成軸',
          quote: 'アカデミーと若手の力で新しい時代を築く',
          tone: 'normal',
          reactionTag: '地元紙が頷く',
          boardDelta: 1,
          trustDelta: 0,
          reaction: '地元紙の記者が深く頷きながらメモを走らせた。育成への明確な投資姿勢に、会見場から静かな共感が広がる。'
        },
        {
          value: 'financial_discipline',
          orbLabel: '財務規律',
          stance: '財務規律',
          icon: 'scale',
          intent: '無謀な出費を戒め、予算規律を守りながら掘り出し物を見極める堅実経営を強調する。',
          label: '身の丈を守り、規律ある財務で価値ある戦力を見極める',
          sub: '公約：財務健全',
          pledgeLabel: '財務規律重視',
          quote: '規律ある経営と賢明な補強で戦う',
          tone: 'calm',
          reactionTag: '冷静な評価',
          boardDelta: 3,
          trustDelta: -1,
          reaction: '経済担当記者が満足そうに頷く一方、最前列の番記者はやや慎重な眼差しでペンを動かした。'
        }
      ]
    },
    {
      id: 'q2_manager',
      field: 'pledgeManager',
      mediaName: 'タクティカル・レビュー',
      reporterLabel: '戦術専門誌デスク',
      questionTemplate: 'フロントと現場の距離感は常に議論になります。監督やコーチ陣とはどのような関係を築いていく考えですか？',
      options: [
        {
          value: 'trust_manager',
          orbLabel: '監督へ一任',
          stance: '現場裁量を尊重',
          icon: 'shield',
          intent: 'ピッチ上の采配や起用は監督の裁量に委ね、フロントは勝てる環境づくりに徹する立場を明言する。',
          label: 'ピッチの判断は監督に託す。フロントは勝てる環境づくりに徹する',
          sub: '現場尊重スタンス',
          pledgeLabel: '現場裁量尊重',
          quote: '監督が集中できる環境をフロントが全力で支える',
          tone: 'calm',
          reactionTag: '現場への信頼',
          boardDelta: -1,
          trustDelta: 5,
          reaction: '「現場の全権を尊重する明快なスタンスですね」とデスクが頷く。ロッカールームにも好意的に伝わりそうだ。'
        },
        {
          value: 'collaborate',
          orbLabel: '対話と協調',
          stance: '対話とデータ協調',
          icon: 'handshake',
          intent: 'データ分析と密な対話を軸に、監督と二人三脚で戦術と編成の方向性を揃える考えを示す。',
          label: 'データと対話を重ね、監督と二人三脚でクラブの軸を揃える',
          sub: '協調バランス型',
          pledgeLabel: '現場・フロント協調',
          quote: '対話とデータで監督と一つの方向を向く',
          tone: 'normal',
          reactionTag: '納得の空気',
          boardDelta: 2,
          trustDelta: 2,
          reaction: '落ち着いた受け答えに会場の空気が和らぐ。近代的なフロント運営への期待が、記者の手元に書き留められた。'
        },
        {
          value: 'results_first',
          orbLabel: '結果至上',
          stance: '厳格・結果至上',
          icon: 'flame',
          intent: '情や過去の実績に流されず、立場を問わず結果のみを厳格な評価基準とする覚悟を突きつける。',
          label: '馴れ合いは作らない。立場を問わず結果ですべてを評価する',
          sub: '厳格・結果至上主義',
          pledgeLabel: '結果至上主義',
          quote: '馴れ合いは不要、結果ですべてを評価する',
          tone: 'bold',
          reactionTag: '緊張が走る',
          boardDelta: 4,
          trustDelta: -4,
          reaction: '会場の空気が一瞬で張り詰めた。カメラのシャッターが立て続けに切れ、「監督にも厳しい基準を課す覚悟」と速報が打たれる。'
        }
      ]
    },
    {
      id: 'q3_target',
      field: 'pledgeTarget',
      mediaName: '地元紙ガゼット',
      reporterLabel: 'クラブ番記者',
      questionTemplate: '最後に、今季の目標は「{targetLabel}」と掲げられています。スタンドで待つサポーターへ一言メッセージをお願いします。',
      options: [
        {
          value: 'ambitious',
          orbLabel: '目標超え',
          stance: '目標超え宣言',
          icon: 'crown',
          intent: '{targetLabel}を通過点と位置づけ、さらに上の順位へ挑む強気な姿勢をサポーターへ約束する。',
          label: '{targetLabel}は通過点にすぎない。さらなる高みを必ず見せる',
          sub: '強気宣言（達成時高評価 / 未達時厳格）',
          pledgeLabel: '目標超え宣言',
          quote: '{targetLabel}は通過点、さらなる高みへ挑む',
          tone: 'bold',
          reactionTag: 'フラッシュ集中',
          boardDelta: 1,
          trustDelta: 1,
          reaction: '一斉にフラッシュが焚かれ、会見場が白く弾けた。「新GM、初日から堂々の強気宣言」――翌朝の一面見出しが決まった瞬間だ。'
        },
        {
          value: 'realistic',
          orbLabel: '目標必達',
          stance: '目標必達',
          icon: 'target',
          intent: '大言壮語を避け、まずは{targetLabel}を確実に掴み取る現実的な決意を一戦必勝で伝える。',
          label: 'まずは{targetLabel}を確実に掴み取る。一戦ずつ結果で証明する',
          sub: '堅実宣言（標準バランス）',
          pledgeLabel: '目標必達',
          quote: 'まずは{targetLabel}を確実に掴み取る',
          tone: 'normal',
          reactionTag: '堅実な手応え',
          boardDelta: 2,
          trustDelta: 1,
          reaction: '番記者が静かに頷き、メモを閉じた。大言壮語を避け、クラブの現在地を見据えた現実的な言葉が好印象を残した。'
        },
        {
          value: 'foundation',
          orbLabel: '土台重視',
          stance: '土台と戦う姿勢',
          icon: 'shield',
          intent: '目先の順位以上に、90分間誇れるフットボールと長く戦い抜けるクラブの土台を築く誓いを語る。',
          label: '順位以上に、90分間誇れるフットボールと揺るがない土台を築く',
          sub: '土台重視（序盤の重圧軽減）',
          pledgeLabel: '土台と姿勢重視',
          quote: '90分間戦い抜く誇り高きクラブを築き上げる',
          tone: 'calm',
          reactionTag: '静かな拍手',
          boardDelta: 0,
          trustDelta: 2,
          reaction: '誠実な語り口に、会場の奥から控えめな拍手が起きた。派手な言葉はなくとも、長く支持される言葉として響いた。'
        }
      ]
    }
  ];

  function getGmBackgroundDef(bgId) {
    return GM_BACKGROUNDS.find(b => b.id === bgId) || GM_BACKGROUNDS[GM_BACKGROUNDS.length - 1];
  }

  function getClubScenarioDef(scenarioId) {
    return CLUB_SCENARIOS[scenarioId] || CLUB_SCENARIOS.d1_mid_rebuild;
  }

  function resolveClubScenarioId(club, divisionCode, categoryKey) {
    const divStr = String(divisionCode || 'd1').toLowerCase();
    const isTopDiv = divStr === 'd1' || divStr.endsWith('-d1') || divStr === 'eng_d1';
    const cat = String(categoryKey || '').toLowerCase();
    if (isTopDiv) {
      if (cat === 'title_ucl') return 'd1_title_pressure';
      if (cat === 'euro_race') return 'd1_euro_ambition';
      if (cat === 'relegation') return 'd1_survival_fight';
      return 'd1_mid_rebuild';
    }
    if (cat === 'title_ucl') {
      return 'lower_relegation_rebound';
    }
    if (cat === 'euro_race') {
      return 'lower_promotion_push';
    }
    return 'lower_grassroots_rebuild';
  }

  function _fillTemplate(str, vars) {
    return String(str || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));
  }

  function createDefaultGmProfile(overrides = {}) {
    const base = {
      backgroundId: 'club_insider',
      clubScenarioId: 'd1_mid_rebuild',
      appointedClubId: null,
      appointedSeason: 1,
      prologueSummary: '',
      pressConference: {
        completed: false,
        skipped: false,
        pledgeTransfer: 'win_now',
        pledgeManager: 'collaborate',
        pledgeTarget: 'realistic',
        headlineQuote: ''
      },
      pledgeEvaluatedSeasons: []
    };
    const merged = Object.assign({}, base, overrides || {});
    merged.pressConference = Object.assign({}, base.pressConference, (overrides && overrides.pressConference) || {});
    if (!Array.isArray(merged.pledgeEvaluatedSeasons)) merged.pledgeEvaluatedSeasons = [];
    return merged;
  }

  function normalizeGmProfile(raw) {
    if (!raw || typeof raw !== 'object') {
      return createDefaultGmProfile({
        pressConference: { completed: true, skipped: true }
      });
    }
    const bgDef = getGmBackgroundDef(raw.backgroundId);
    const scDef = getClubScenarioDef(raw.clubScenarioId);
    const pc = raw.pressConference && typeof raw.pressConference === 'object' ? raw.pressConference : {};
    return {
      backgroundId: bgDef.id,
      clubScenarioId: scDef.id,
      appointedClubId: raw.appointedClubId || null,
      appointedSeason: Number(raw.appointedSeason || 1),
      prologueSummary: String(raw.prologueSummary || ''),
      pressConference: {
        completed: Boolean(pc.completed),
        skipped: Boolean(pc.skipped),
        pledgeTransfer: ['win_now', 'youth_project', 'financial_discipline'].includes(pc.pledgeTransfer) ? pc.pledgeTransfer : 'win_now',
        pledgeManager: ['trust_manager', 'collaborate', 'results_first'].includes(pc.pledgeManager) ? pc.pledgeManager : 'collaborate',
        pledgeTarget: ['ambitious', 'realistic', 'foundation'].includes(pc.pledgeTarget) ? pc.pledgeTarget : 'realistic',
        headlineQuote: String(pc.headlineQuote || '')
      },
      pledgeEvaluatedSeasons: Array.isArray(raw.pledgeEvaluatedSeasons) ? raw.pledgeEvaluatedSeasons.slice(-20) : []
    };
  }

  function getGmStoryEntry(backgroundId, clubScenarioId) {
    const bgDef = getGmBackgroundDef(backgroundId);
    const scDef = getClubScenarioDef(clubScenarioId);
    const bgRow = GM_STORY_MATRIX[bgDef.id] || GM_STORY_MATRIX.club_insider;
    return bgRow[scDef.id] || bgRow.d1_mid_rebuild;
  }

  function _cleanPrologueTargetLabel(rawLabel) {
    const s = String(rawLabel || '上位進出').trim();
    if (/1位.*優勝/.test(s)) return 'リーグ優勝';
    if (/自動昇格/.test(s)) return '自動昇格';
    if (/PO|プレーオフ/.test(s)) return '昇格プレーオフ圏';
    if (/残留/.test(s)) return 'リーグ残留';
    const stripped = s.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim();
    return stripped || '上位進出';
  }

  // プロローグ各ページを厚くする出自別・シナリオ別の追加描写（2段落目）
  const PROLOGUE_BG_PAGE1_TAIL = {
    club_legend: 'かつて背番号を背負って駆けたピッチの記憶が蘇る。古巣を愛する声と同じくらい、「元選手にフロントが務まるのか」という冷ややかな視線もあることは痛いほど分かっていた。',
    data_analyst: 'これまでモニター越しに何千もの試合と数字を分解してきたが、これからは決断の責任そのものを背負うことになる。伝統を重んじる世界が、数字を武器とする異端児をどう受け入れるか――試される時が来た。',
    turnaround_exec: '幾つかの組織を立て直してきた経験はある。しかしフットボールの世界は財務諸表だけでは動かない。赤字を減らすだけでは許されず、毎週末の90分間でサポーターの心を震わせなければならない。',
    super_agent: '裏方として何十件もの移籍交渉をまとめてきた自負はある。だがクラブの看板を背負う立場となれば、短期の取引だけでなく数年先のチーム像とファンからの信頼までを同時に守る必要がある。',
    club_insider: '誰よりも早くクラブハウスへ出勤し、誰よりも遅く明かりを落としてきた日々が報われた形だ。だが裏方として支えることと、全責任を負う頂点に立つことの間には、想像以上に深い溝が横たわっている。'
  };

  const PROLOGUE_SC_PAGE2_TAIL = {
    d1_title_pressure: '街角の売店には、早くも新体制の成否を問う見出しが並んでいる。一つひとつの補強、一試合ごとの結果が、翌朝には厳しく採点される日々がすぐそこまで迫っていた。',
    d1_euro_ambition: '強豪ひしめく{divCode}で定位置を築くのは容易ではない。主力だけでなく、長いシーズンと過密日程を戦い抜く層の厚みと、ここ一番で勝ち切る勝負強さの両方が求められている。',
    d1_mid_rebuild: '「悪くはない」という言葉は、いつしかこのクラブの言い訳になっていた。現状に甘んじる空気を断ち切り、もう一度スタジアムを熱狂で満員にするには、痛みを伴う決断も避けて通れない。',
    d1_survival_fight: '残留争いに敗れれば、クラブの財政も選手たちの誇りも大きく傷つく。大言壮語はいらない。開幕から1ポイントでも多く積み上げるため、今夏の準備で一歩も踏み外すことは許されない。',
    lower_relegation_rebound: '降格の痛手はまだ街にもスタジアムにも残っている。放映権や商業収入が落ち込む現実の中で、1年以内に上の舞台へ戻れるかどうかがクラブの未来を左右する。',
    lower_promotion_push: '昇格を逃した昨季の傷は、まだ街にもロッカールームにも残っている。だがだからこそ、今季のファンは誰よりも熱い。迷いなく前を向ける体制を、開幕までに必ず組み上げなければならない。',
    lower_grassroots_rebuild: '巨大な資本はなくとも、この街に根付いた誇りと声援だけは失われていない。派手な補強に頼らず、確かな目と粘り強い育成で、一歩ずつクラブの土台を築き直す長い旅が始まる。'
  };

  /**
   * 実データ（契約・財政・負傷・年齢・ダービー・ユース・主将）から就任時の「火種」を優先度順に最大2件抽出
   */
  function extractClubOpeningSparks(clubData = {}) {
    const sparks = [];
    const players = Array.isArray(clubData.players) ? clubData.players : [];
    const youth = Array.isArray(clubData.youthPlayers) ? clubData.youthPlayers : [];
    const captainName = clubData.captainName || '';
    const aceName = clubData.aceName || '';
    const firstDerby = clubData.firstDerby || null;

    // 1. 契約最終年の主力
    const expiringStar = clubData.expiringStar || players.find(p => p && p.contractYears <= 1 && p.ovr >= 70);
    if (expiringStar && expiringStar.name) {
      const isCaptainSelf = Boolean(expiringStar.isCaptain || (captainName && expiringStar.name === captainName));
      sparks.push({
        id: 'expiring_star',
        label: '契約最終年の主力',
        shortNote: `${expiringStar.name}（残1年）`,
        isCaptainSelf,
        prologueText: `まず目を引いたのは契約台帳だった。チームの軸である${expiringStar.name}の契約が残り1年を切っている。このまま手を打たなければ、冬以降は移籍金ゼロで他クラブへ流出する現実が迫っていた。`,
        paperNote: `主力${expiringStar.name}の契約問題が最優先課題として浮上している。残留交渉か売却決断か、初動が問われる。`,
        captainLine: isCaptainSelf
          ? `実は私自身の契約も最終年に入っております。他の選手たちも含め、新体制で現有戦力がどう位置づけられるのか関心が集まっています。`
          : `${expiringStar.name}の契約が最終年に入っていることもあり、ロッカールームでも今後の編成方針を気にかける声が出ております。`
      });
    }

    // 2. 財政・給与枠の逼迫
    if (clubData.isWageTight || clubData.isFundsTight) {
      sparks.push({
        id: 'tight_budget',
        label: '財政・給与の制約',
        shortNote: '予算余力に限り',
        prologueText: `財務レポートの数字は想像以上にシビアだった。補強に大きく動けるほどの余力はなく、給与枠とのバランスを崩せば一気に経営が傾く。売るべき選手と残すべき選手の見極めが、最初から試される。`,
        paperNote: `予算制約が厳しい中、今夏の補強は売却益と給与整理を伴う緻密な立ち回りが不可欠とみられている。`,
        captainLine: `クラブの財政状況が楽ではないことは、選手たちも理解しております。限られた条件の中でどうチームを作っていくのか、皆が注目しております。`
      });
    }

    // 3. 負傷離脱中の主力
    if (clubData.injuredStar && clubData.injuredStar.name) {
      const isCaptainSelf = Boolean(clubData.injuredStar.isCaptain || (captainName && clubData.injuredStar.name === captainName));
      sparks.push({
        id: 'injured_star',
        label: '主力の開幕前離脱',
        shortNote: `${clubData.injuredStar.name} 離脱中`,
        isCaptainSelf,
        prologueText: `メディカル報告の1行目に、主力${clubData.injuredStar.name}の名前があった。開幕を前に戦線を離れている事実は重い。復帰を待つか、代役を市場で確保するか、限られた時間で判断を下さなければならない。`,
        paperNote: `主軸${clubData.injuredStar.name}の負傷離脱により、代役確保と選手層の底上げが急務となっている。`,
        captainLine: isCaptainSelf
          ? `開幕前に私自身が負傷離脱しており、申し訳なく思っております。その分、代わりに出場機会を掴もうとしている選手たちの意欲は高まっております。`
          : `${clubData.injuredStar.name}が開幕前に負傷離脱している状況ですが、控えの選手たちも含めてチーム全体で補おうとしております。`
      });
    }

    // 4. 直近のダービー／注目カード
    if (firstDerby && firstDerby.oppName) {
      const derbyLabel = firstDerby.label || 'ダービー戦';
      sparks.push({
        id: 'early_derby',
        label: `注目の${derbyLabel}`,
        shortNote: `vs ${firstDerby.oppName}`,
        prologueText: `日程表の序盤に赤線が引かれていた。${firstDerby.dateLabel ? `${firstDerby.dateLabel}、` : ''}宿敵${firstDerby.oppName}との${derbyLabel}が待っている。街の空気を一気に味方につけるか、序盤から逆風を浴びるか――最初の大きな分水嶺だ。`,
        paperNote: `序盤戦の注目は${firstDerby.oppName}との${derbyLabel}。新体制の真価が最初のビッグマッチで試される。`,
        captainLine: `序盤から${firstDerby.oppName}との${derbyLabel}が控えております。この街のファンにとって特別な一戦ですので、開幕から万全の状態で臨みたいところです。`
      });
    }

    // 5. ユースの有望株
    const youthProspect = clubData.youthProspect || youth[0];
    if (youthProspect && youthProspect.name) {
      sparks.push({
        id: 'youth_prospect',
        label: 'アカデミーの逸材',
        shortNote: `${youthProspect.name}（${youthProspect.age || 18}歳）`,
        prologueText: `アカデミーの育成記録に、気になる名前が躍っていた。${youthProspect.age || 18}歳の${youthProspect.name}。トップチームへの昇格を心待ちにする若き原石に、どのタイミングで舞台を与えるのかも新GMの楽しみな仕事だ。`,
        paperNote: `下部組織の有望株${youthProspect.name}の処遇にも注目が集まる。育成重視か即戦力重視かの色が見えそうだ。`,
        captainLine: `アカデミーの${youthProspect.name}をはじめ、若い選手たちもトップ昇格を目指して良い動きを見せております。`
      });
    }

    // 6. 世代交代（主力平均年齢が高め）
    if (Number(clubData.starterAvgAge || 0) >= 28.2) {
      sparks.push({
        id: 'aging_squad',
        label: '世代交代の課題',
        shortNote: `平均${Number(clubData.starterAvgAge).toFixed(1)}歳`,
        prologueText: `スカッド一覧を眺めると、主力の平均年齢は${Number(clubData.starterAvgAge).toFixed(1)}歳に達していた。経験値は申し分ないが、長いシーズンと数年先を見据えれば、若手へのバトンタッチを少しずつ始めなければならない。`,
        paperNote: `主力陣の高齢化が指摘される中、目先の勝ち点と将来への若返りをどう両立するかが鍵を握る。`,
        captainLine: `ベテランの経験はこのチームの強みですが、将来に向けた世代交代を意識する時期に来ていることも感じております。`
      });
    }

    // 7. フォールバック（常に1件は返す）
    if (sparks.length === 0) {
      const watchName = captainName || aceName || '主力選手';
      sparks.push({
        id: 'captain_gaze',
        label: '新体制への視線',
        shortNote: `${watchName}らの期待と警戒`,
        prologueText: `まだ監督もコーチも決まっていない更衣室に、選手たちの静かな期待と警戒が混ざり合っている。主軸の${watchName}をはじめ、全員が「この新GMは何を変え、何を守るのか」をじっと見極めていた。`,
        paperNote: `まずは指導陣の選任と夏の補強方針が焦点だ。主軸の${watchName}を中心に、どこまで結束を高められるかが試される。`,
        captainLine: `体制が大きく切り替わったばかりですので、選手たちも今季のクラブがどちらへ向かうのかを静かに見守っております。`
      });
    }

    return sparks.slice(0, 2);
  }

  /**
   * 記者会見後の朝刊詳細（案4：会見の選択・出自・火種に応じて解説と世論を大きく変化させる）
   */
  function buildPressNewspaperDetails(outcome = {}, ctx = {}) {
    const bgDef = getGmBackgroundDef(ctx.backgroundId);
    const clubName = ctx.clubName || 'クラブ';
    const sparks = Array.isArray(ctx.sparks) && ctx.sparks.length > 0
      ? ctx.sparks
      : extractClubOpeningSparks(ctx);
    const mainSpark = sparks[0];
    const secondSpark = sparks[1] || null;

    let deskBody = '';
    if (outcome.pledgeTarget === 'ambitious') {
      deskBody = `掲げた強気の宣言は退路を断つ覚悟の表れだ。${bgDef.shortTitle}の${ctx.gmName || '新GM'}が結果を逃せば批判は倍増する一方、掴み取れば一気に時代を築く。`;
    } else if (outcome.pledgeTarget === 'foundation') {
      deskBody = `現実路線で土台を固める姿勢を打ち出した。派手さはないが、中長期の安定とクラブの軸を取り戻すには理にかなった第一声といえる。`;
    } else {
      deskBody = `目標達成を明確に掲げた堅実な会見となった。${bgDef.shortTitle}としての強みを、まずは夏の市場と指導陣の選任でどう示すかが問われる。`;
    }

    let fanVoice = '';
    if (outcome.pledgeTransfer === 'win_now') {
      fanVoice = `「即戦力を獲ると言い切ってくれたのが嬉しい。今夏の本気度を楽しみに待っている」`;
    } else if (outcome.pledgeTransfer === 'youth_project') {
      fanVoice = `「若手と育成に本気で賭けるなら応援する。アカデミーの選手たちが輝くシーズンにしてほしい」`;
    } else {
      fanVoice = `「資金を守りながら戦うのは難しいが、クラブを潰さない経営も大事だ。賢い補強に期待したい」`;
    }

    let rivalOrFieldNote = '';
    if (outcome.pledgeManager === 'results_first') {
      rivalOrFieldNote = `「結果がすべて」の厳しい基準を明言したことで、指導陣候補やロッカールームには緊張感が走っている。`;
    } else if (outcome.pledgeManager === 'trust_manager') {
      rivalOrFieldNote = `現場の裁量を尊重する姿勢は監督候補から好評を得やすい。あとは適切な指揮官を選べるかに懸かる。`;
    } else {
      rivalOrFieldNote = `対話とデータを重視する新方針に、クラブ内外からは近代的なフロント運営への期待が寄せられている。`;
    }

    const sideNotes = [
      {
        tag: '本紙解説',
        source: 'フットボール部デスク',
        body: deskBody
      },
      {
        tag: '現地の声',
        source: `${clubName} サポーター`,
        body: `${fanVoice} ${rivalOrFieldNote}`
      }
    ];

    if (mainSpark) {
      sideNotes.push({
        tag: mainSpark.label,
        source: '今夏の焦点',
        body: secondSpark ? `${mainSpark.paperNote}` : mainSpark.paperNote
      });
    }

    const indexPages = [
      '2面 会見一問一答',
      mainSpark ? `3面 ${mainSpark.label}` : '3面 今夏の補強予算',
      secondSpark ? `5面 ${secondSpark.label}` : '5面 チーム戦力分析'
    ];
    const earText = mainSpark
      ? `2面 会見全文 / 3面 ${mainSpark.label}`
      : '2面 会見全文 / 3面 予算分析';

    return {
      sideNotes,
      indexPages,
      earText,
      photoCaption: `${clubName} 就任会見（${(outcome.pledgeLabels || []).join('・')}）`
    };
  }

  /**
   * 監督選任完了後の初対面あいさつ（案3：会見の公約・出自・監督方針を反映）
   */
  function buildManagerFirstMeetingText(ctx = {}) {
    const gmName = ctx.gmName || 'GM';
    const mgrName = ctx.mgrName || '監督';
    const formation = ctx.formation || '4-3-3';
    const tacticLabel = ctx.tacticLabel || 'バランス';
    const pc = ctx.pressConference || {};
    const bgDef = getGmBackgroundDef(ctx.backgroundId);

    let pledgeReaction = 'フロントと現場で同じ方向を向いて、まずは開幕に向けて良い準備を進めましょう。';
    if (pc.pledgeManager === 'results_first') {
      pledgeReaction = '会見での「結果がすべて」という言葉、拝見しました。厳しい世界であることは承知の上です。結果でお返ししますよ。';
    } else if (pc.pledgeManager === 'trust_manager') {
      pledgeReaction = '現場の裁量を任せると明言してくださったのは心強い。ピッチ上のことは私に任せてください。';
    } else if (pc.pledgeTransfer === 'youth_project') {
      pledgeReaction = '若手と育成に力を入れる方針には賛成です。伸び盛りの選手に積極的に機会を与えましょう。';
    } else if (pc.pledgeTransfer === 'win_now') {
      pledgeReaction = '即戦力を揃えて勝負に出るという宣言、私も同じ考えです。まずは必要なピースを市場で探しましょう。';
    }

    const bgLine = bgDef.managerWishIntro || '';
    return [
      `${gmName}さん、改めまして新監督の${mgrName}です。基本布陣は「${formation} / ${tacticLabel}」を軸に、このチームの長所を引き出していきます。`,
      `${pledgeReaction}${bgLine ? ` ${bgLine}` : ''}`
    ];
  }

  /**
   * 主将とのロッカールーム初対面イベント（案3：自然な敬語・火種共有＋噛み合う3択の方針宣言）
   */
  function buildCaptainGreetingData(ctx = {}) {
    const clubName = ctx.clubName || 'クラブ';
    const captainName = ctx.captainName || '主将';
    const mgrName = ctx.mgrName || '新監督';
    const sparks = Array.isArray(ctx.sparks) && ctx.sparks.length > 0
      ? ctx.sparks
      : extractClubOpeningSparks(ctx);
    const spark = sparks[0];
    const pc = ctx.pressConference || {};

    let opener = `はじめまして、GM。キャプテンを務めております${captainName}です。新体制のスタートにあたり、現場を代表してご挨拶に伺いました。`;
    if (pc.pledgeTarget === 'ambitious') {
      opener = `はじめまして、GM。キャプテンの${captainName}です。就任会見での力強い目標宣言、ロッカールームでも大きな話題になっております。`;
    } else if (pc.pledgeManager === 'results_first') {
      opener = `はじめまして、GM。キャプテンの${captainName}です。「結果ですべてを評価する」という会見のお言葉に、選手たちも背筋が伸びております。`;
    }

    const contextLine = spark && spark.captainLine
      ? spark.captainLine
      : `${mgrName}監督のもとで新たなスタートを切るにあたり、選手たちもクラブの方向性に注目しております。`;
    const questionLine = `${contextLine} 今季の${clubName}の編成やチーム作りにおいて、GMが現有戦力に対して最も重視される方針をお聞かせいただけますでしょうか。`;

    return {
      pages: [opener, questionLine],
      choices: [
        {
          id: 'unite_locker',
          label: '現有戦力の結束と主力の慰留を最優先に進める',
          sub: '監督信頼度 +3 / 理事会評価 +0',
          trustDelta: 3,
          boardDelta: 0,
          reply: `ありがとうございます。そのお言葉を伺えて安心いたしました。私からも選手たちへ伝え、開幕に向けてチームの一体感を高めてまいります。`,
          journalDetail: `主将${captainName}との初面談で「現有戦力の結束・慰留重視」を伝達`
        },
        {
          id: 'healthy_competition',
          label: '実績や契約年数に関わらず、公平な競争で序列を決める',
          sub: '監督信頼度 +1 / 理事会評価 +2',
          trustDelta: 1,
          boardDelta: 2,
          reply: `承知いたしました。健全な競争こそ強いチームの条件だと私も思います。${mgrName}監督のもとで、全員がピッチで価値を示せるよう引き締めてまいります。`,
          journalDetail: `主将${captainName}との初面談で「公平な競争」を宣言`
        },
        {
          id: 'club_standard',
          label: 'クラブの将来を見据え、必要なら入れ替えも辞さない',
          sub: '監督信頼度 -1 / 理事会評価 +4',
          trustDelta: -1,
          boardDelta: 4,
          reply: `厳しい方針ですが、それだけの覚悟で就任されたのだと受け止めました。プロとして結果でお応えできるよう、ロッカールーム全体で気を引き締めます。`,
          journalDetail: `主将${captainName}との初面談で「将来を見据えた刷新姿勢」を明言`
        }
      ]
    };
  }

  function buildGmPrologueData(ctx = {}) {
    const bgDef = getGmBackgroundDef(ctx.backgroundId);
    const scDef = getClubScenarioDef(ctx.clubScenarioId);
    const entry = getGmStoryEntry(bgDef.id, scDef.id);
    const cleanTarget = _cleanPrologueTargetLabel(ctx.targetLabel);
    const vars = {
      clubName: ctx.clubName || 'クラブ',
      gmName: ctx.gmName || 'L. Vance',
      divCode: ctx.divCode || 'ENG-D1',
      targetLabel: cleanTarget,
      aceName: ctx.aceName || '主力選手',
      fundsText: ctx.fundsText || '£20.0M'
    };
    const sparks = Array.isArray(ctx.sparks) && ctx.sparks.length > 0
      ? ctx.sparks
      : extractClubOpeningSparks(ctx);
    const mainSpark = sparks[0];
    const secondSpark = sparks[1] || null;

    const p1Tail = _fillTemplate(PROLOGUE_BG_PAGE1_TAIL[bgDef.id] || PROLOGUE_BG_PAGE1_TAIL.club_insider, vars);
    const p2Tail = _fillTemplate(PROLOGUE_SC_PAGE2_TAIL[scDef.id] || PROLOGUE_SC_PAGE2_TAIL.d1_mid_rebuild, vars);
    const p3Lead = mainSpark ? mainSpark.prologueText : '';
    const p3Tail = secondSpark
      ? secondSpark.prologueText
      : `まだ指導陣は空席のままだ。クラブの未来を誰に託し、どう再設計していくのか――${vars.gmName}の長い1年目が、静かな朝のクラブハウスから始まろうとしていた。`;

    return {
      background: bgDef,
      scenario: scDef,
      cleanTargetLabel: cleanTarget,
      pairTitle: entry.pairTitle,
      hookSummary: _fillTemplate(entry.hookSummary, vars),
      sparks,
      pages: [
        {
          eyebrow: '6月下旬 — 招聘の打診',
          title: entry.pairTitle,
          body: `${_fillTemplate(entry.page1, vars)}\n\n${p1Tail}`,
          footnote: `${vars.clubName} / ${scDef.label}`
        },
        {
          eyebrow: '理事会面談 — 託された課題',
          title: `${vars.divCode} 目標 ${cleanTarget}`,
          body: `${_fillTemplate(entry.page2, vars)}\n\n${p2Tail}`,
          footnote: `保有資金 ${vars.fundsText} ・ 主軸 ${vars.aceName}`
        },
        {
          eyebrow: '7月1日 未明 — ロッカールームの火種',
          title: mainSpark ? mainSpark.label : '最初の一歩',
          body: `${p3Lead}\n\n${p3Tail}`,
          footnote: secondSpark ? `${mainSpark.shortNote} ・ ${secondSpark.shortNote}` : (mainSpark ? mainSpark.shortNote : `${vars.clubName}`)
        },
        {
          eyebrow: '7月1日 — GM就任契約書',
          title: `${vars.clubName} ゼネラルマネージャー辞令`,
          isContractPage: true,
          body: _fillTemplate(entry.boardLetter, vars),
          footnote: `${bgDef.shortTitle} ・ ${vars.gmName}`
        }
      ],
      boardLetterBody: _fillTemplate(entry.boardLetter, vars),
      newsAngle: _fillTemplate(entry.newsAngle, vars),
      snsFanPos: _fillTemplate(entry.snsPos, vars),
      snsFanCrit: _fillTemplate(entry.snsCrit, vars)
    };
  }

  function buildPressConferenceQuestions(ctx = {}) {
    const cleanTarget = _cleanPrologueTargetLabel(ctx.targetLabel || '上位進出');
    const vars = {
      clubName: ctx.clubName || 'クラブ',
      gmName: ctx.gmName || 'L. Vance',
      divCode: ctx.divCode || 'ENG-D1',
      targetLabel: cleanTarget
    };
    return GM_PRESS_CONFERENCE_QUESTIONS.map(q => ({
      id: q.id,
      field: q.field,
      mediaName: q.mediaName,
      reporterLabel: q.reporterLabel,
      question: _fillTemplate(q.questionTemplate, vars),
      options: q.options.map(opt => ({
        ...opt,
        intent: _fillTemplate(opt.intent || '', vars),
        label: _fillTemplate(opt.label, vars),
        quote: _fillTemplate(opt.quote, vars),
        reaction: _fillTemplate(opt.reaction, vars)
      }))
    }));
  }

  function buildPressConferenceOutcome(answers = {}, ctx = {}) {
    const questions = buildPressConferenceQuestions(ctx);
    const picked = {};
    let boardDelta = 0;
    let trustDelta = 0;
    const pledgeLabels = [];
    const quotes = [];

    questions.forEach(q => {
      const val = answers[q.field] || q.options[1].value;
      const opt = q.options.find(o => o.value === val) || q.options[1];
      picked[q.field] = opt;
      boardDelta += opt.boardDelta || 0;
      trustDelta += opt.trustDelta || 0;
      pledgeLabels.push(opt.pledgeLabel);
      quotes.push(opt.quote);
    });

    const gmName = ctx.gmName || 'L. Vance';
    const clubName = ctx.clubName || 'クラブ';
    const divCode = ctx.divCode || 'ENG-D1';
    const targetLabel = ctx.targetLabel || '上位進出';
    const bgDef = getGmBackgroundDef(ctx.backgroundId);
    const headlineQuote = picked.pledgeTarget ? picked.pledgeTarget.quote : `「${targetLabel}」を目指す`;

    const pressHeadline = `${gmName}新GMが就任会見　「${headlineQuote}」`;
    const pressBody = `${clubName}の新GMに就任した${gmName}氏（${bgDef.shortTitle}）が初の記者会見に臨んだ。補強については「${picked.pledgeTransfer.quote}」、現場との関係には「${picked.pledgeManager.quote}」と言明。最後はサポーターへ「${headlineQuote}」と力強く語り、${divCode}開幕へ向けた決意を示した。`;

    const snsComments = [];
    if (picked.pledgeTransfer.value === 'win_now') {
      snsComments.push({
        authorType: 'fan',
        body: `新GMの会見、即戦力補強を明言してくれた！今夏の市場、本気で期待していいんだよな？`,
        tags: ['#移籍市場', '#新GM会見']
      });
    } else if (picked.pledgeTransfer.value === 'youth_project') {
      snsComments.push({
        authorType: 'fan',
        body: `ユースと若手中心の長期路線、大賛成！アカデミーから次世代のエースが育つのが楽しみ。`,
        tags: ['#育成路線', '#新GM会見']
      });
    } else {
      snsComments.push({
        authorType: 'media',
        body: `${clubName}の${gmName}新GMは財務規律を強調。堅実な資金運用でどこまで競争力を保てるかが焦点に。`,
        tags: ['#財務規律', '#新GM会見']
      });
    }

    if (picked.pledgeTarget.value === 'ambitious') {
      snsComments.push({
        authorType: 'media',
        body: `【速報】${clubName}の${gmName}新GM、「${headlineQuote}」と強気宣言。プレッシャーを自ら背負う形に。`,
        tags: ['#強気宣言', '#新体制']
      });
    } else if (picked.pledgeTarget.value === 'foundation') {
      snsComments.push({
        authorType: 'fan',
        body: `大言壮語より「戦い抜く姿勢と土台」を語ってくれたのが好印象。まずは開幕戦を楽しみに待つ。`,
        tags: ['#新体制', '#クラブ応援']
      });
    } else {
      snsComments.push({
        authorType: 'fan',
        body: `目標「${targetLabel}」の確実な達成を明言。地に足のついた現実的な会見だったな。`,
        tags: ['#新体制', '#目標必達']
      });
    }

    return {
      pledgeTransfer: picked.pledgeTransfer.value,
      pledgeManager: picked.pledgeManager.value,
      pledgeTarget: picked.pledgeTarget.value,
      pledgeLabels,
      headlineQuote,
      boardDelta,
      trustDelta,
      pressHeadline,
      pressBody,
      snsComments,
      journalSummary: `${bgDef.shortTitle}として就任。公約：${pledgeLabels.join('・')}`
    };
  }

  function getGmBackgroundPassive(state) {
    const profile = state && state.gmProfile ? state.gmProfile : null;
    const def = getGmBackgroundDef(profile && profile.backgroundId);
    return def.passives || {
      scoutDaysMultiplier: 1.0,
      sponsorAmountMultiplier: 1.0,
      negotiationBonus: 0,
      lossTrustMitigation: 0
    };
  }

  /**
   * シーズン終了時に記者会見の公約達成を判定する
   */
  function evaluateSeasonPledgeResult(gmProfile, stats = {}) {
    const profile = normalizeGmProfile(gmProfile);
    const pc = profile.pressConference || {};
    const results = [];

    // 1. 補強・編成公約
    if (pc.pledgeTransfer === 'win_now') {
      const ok = Boolean(stats.metLeagueTarget) || (Number(stats.signingsCount || 0) >= 2 && Number(stats.rankDiffFromTarget || 99) <= 2);
      results.push({ key: 'transfer', label: '即戦力補強', achieved: ok });
    } else if (pc.pledgeTransfer === 'youth_project') {
      const ok = Number(stats.youthPromotedCount || 0) >= 1 || Number(stats.u21PlayersUsed || 0) >= 2;
      results.push({ key: 'transfer', label: '若手・育成軸', achieved: ok });
    } else {
      const ok = Boolean(stats.isFinanciallyHealthy);
      results.push({ key: 'transfer', label: '財務規律重視', achieved: ok });
    }

    // 2. 目標公約
    if (pc.pledgeTarget === 'ambitious') {
      const ok = Boolean(stats.beatLeagueTarget);
      results.push({ key: 'target', label: '目標超え宣言', achieved: ok });
    } else if (pc.pledgeTarget === 'realistic') {
      const ok = Boolean(stats.metLeagueTarget);
      results.push({ key: 'target', label: '目標必達', achieved: ok });
    } else {
      const ok = !Boolean(stats.relegated) && Number(stats.boardConfidence || 0) >= 55;
      results.push({ key: 'target', label: '土台と姿勢重視', achieved: ok });
    }

    const achievedCount = results.filter(r => r.achieved).length;
    let boardDelta = 0;
    if (achievedCount === results.length) {
      boardDelta = pc.pledgeTarget === 'ambitious' ? 6 : 4;
    } else if (achievedCount === 0 && pc.pledgeTarget === 'ambitious') {
      boardDelta = -4;
    } else if (achievedCount === 0) {
      boardDelta = -2;
    }

    return {
      results,
      achievedCount,
      totalCount: results.length,
      boardDelta,
      summaryText: results.map(r => `${r.label}:${r.achieved ? '達成' : '未達'}`).join(' ／ ')
    };
  }

  const exported = {
    GM_BACKGROUNDS,
    CLUB_SCENARIOS,
    GM_STORY_MATRIX,
    GM_PRESS_CONFERENCE_QUESTIONS,
    getGmBackgroundDef,
    getClubScenarioDef,
    resolveClubScenarioId,
    createDefaultGmProfile,
    normalizeGmProfile,
    getGmStoryEntry,
    buildGmPrologueData,
    extractClubOpeningSparks,
    buildPressNewspaperDetails,
    buildManagerFirstMeetingText,
    buildCaptainGreetingData,
    buildPressConferenceQuestions,
    buildPressConferenceOutcome,
    getGmBackgroundPassive,
    evaluateSeasonPledgeResult
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (global) {
    Object.assign(global, exported);
    global.GmStoryData = exported;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
