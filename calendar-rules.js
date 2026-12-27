/**
 * 年度非依存の現実準拠カレンダー・国際大会スケジュール規則
 * ブラウザ（グローバル関数）および Node.js（module.exports）の両方で利用可能
 */
(function (root) {
  'use strict';

  const CALENDAR_RULES_VERSION = 2;

  /**
   * ローカル日付を生成（month は 1-12）
   */
  function makeLocalDate(year, month, day) {
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  }

  /**
   * 2つの日付のカレンダー日数差（dateB - dateA、UTC基準でDSTズレを防止）
   */
  function diffDays(dateA, dateB) {
    const utcA = Date.UTC(dateA.getFullYear(), dateA.getMonth(), dateA.getDate());
    const utcB = Date.UTC(dateB.getFullYear(), dateB.getMonth(), dateB.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  /**
   * 指定日以降で最初に到来する targetDow（0:日〜6:土）の日付を返す
   */
  function firstWeekdayOnOrAfter(year, month, day, targetDow) {
    const base = makeLocalDate(year, month, day);
    const curDow = base.getDay();
    const delta = (targetDow - curDow + 7) % 7;
    return makeLocalDate(year, month, day + delta);
  }

  /**
   * 指定日以前で最後に到来した targetDow（0:日〜6:土）の日付を返す
   */
  function lastWeekdayOnOrBefore(year, month, day, targetDow) {
    const base = makeLocalDate(year, month, day);
    const curDow = base.getDay();
    const delta = (curDow - targetDow + 7) % 7;
    return makeLocalDate(year, month, day - delta);
  }

  /**
   * 指定月の第n指定曜日を返す（n は 1始まり）
   */
  function nthWeekdayOfMonth(year, month, targetDow, n) {
    const first = firstWeekdayOnOrAfter(year, month, 1, targetDow);
    return makeLocalDate(first.getFullYear(), first.getMonth() + 1, first.getDate() + (n - 1) * 7);
  }

  /**
   * シーズン基準日（seasonYear年7月1日）からのオフセット日数を返す
   */
  function dayOffsetFromJuly1(seasonYear, date) {
    return diffDays(makeLocalDate(seasonYear, 7, 1), date);
  }

  /**
   * シーズン日数（通常365日、2/29を含む年度は366日）
   */
  function getSeasonTotalDays(seasonYear) {
    return diffDays(makeLocalDate(seasonYear, 7, 1), makeLocalDate(seasonYear + 1, 7, 1));
  }

  /**
   * 指定暦年（calYear）に開催される国際大会（架空名称）一覧を返す
   * - WCH: calYear % 4 === 2 (2026, 2030, ...) 6/10〜6/16の木曜開幕、39日間（日曜決勝）
   * - EUN / SAN / NCN: calYear % 4 === 0 (2028, 2032, ...) 6/9〜6/15の金曜開幕、31日間（日曜決勝）
   * - ACN: calYear % 4 === 0 (2028, 2032, ...) 1/3〜1/9の土曜開幕、29日間（土曜決勝）
   * - AFN: calYear % 2 === 1 (2027, 2029, 2031, ...) 1/3〜1/9の土曜開幕、29日間（土曜決勝）
   */
  function getInternationalTournamentsForCalendarYear(calYear) {
    const list = [];

    // 1月大会：アジア選手権 (ACN) — 2028年から4年おき偶数年
    if (calYear % 4 === 0) {
      const start = firstWeekdayOnOrAfter(calYear, 1, 3, 6);
      const end = makeLocalDate(start.getFullYear(), start.getMonth() + 1, start.getDate() + 28);
      list.push({
        code: 'ACN',
        name: 'アジア選手権',
        calYear,
        seasonTiming: 'winter',
        blocksClubMatches: false,
        regions: ['ASIA_OCEANIA'],
        maxTeams: null,
        startDate: start,
        endDate: end
      });
    }

    // 1月大会：アフリカ選手権 (AFN) — 奇数年開催
    if (calYear % 2 === 1) {
      const start = firstWeekdayOnOrAfter(calYear, 1, 3, 6);
      const end = makeLocalDate(start.getFullYear(), start.getMonth() + 1, start.getDate() + 28);
      list.push({
        code: 'AFN',
        name: 'アフリカ選手権',
        calYear,
        seasonTiming: 'winter',
        blocksClubMatches: false,
        regions: ['AFRICA'],
        maxTeams: null,
        startDate: start,
        endDate: end
      });
    }

    // 夏大会：世界選手権 (WCH) — 2026, 2030, ...
    if (calYear % 4 === 2) {
      const start = firstWeekdayOnOrAfter(calYear, 6, 10, 4); // 木曜開幕（2026年は6/11）
      const end = makeLocalDate(start.getFullYear(), start.getMonth() + 1, start.getDate() + 38); // 日曜決勝（2026年は7/19）
      list.push({
        code: 'WCH',
        name: '世界選手権',
        calYear,
        seasonTiming: 'summer',
        blocksClubMatches: true,
        regions: ['ALL'],
        maxTeams: 48,
        startDate: start,
        endDate: end
      });
    }

    // 夏大会：欧州・南米・北中米選手権 (EUN / SAN / NCN) — 2028, 2032, ...
    if (calYear % 4 === 0) {
      const start = firstWeekdayOnOrAfter(calYear, 6, 9, 5); // 金曜開幕
      const end = makeLocalDate(start.getFullYear(), start.getMonth() + 1, start.getDate() + 30); // 日曜決勝
      const summerDefs = [
        { code: 'EUN', name: '欧州選手権', regions: ['EUROPE'] },
        { code: 'SAN', name: '南米選手権', regions: ['SOUTH_AMERICA'] },
        { code: 'NCN', name: '北中米選手権', regions: ['NORTH_AMERICA'] }
      ];
      for (const sd of summerDefs) {
        list.push({
          code: sd.code,
          name: sd.name,
          calYear,
          seasonTiming: 'summer',
          blocksClubMatches: true,
          regions: sd.regions,
          maxTeams: null,
          startDate: start,
          endDate: end
        });
      }
    }

    return list;
  }

  /**
   * シーズン（seasonYear/7/1 〜 seasonYear+1/6/30）に重なる国際大会をすべて取得
   */
  function getSeasonTournaments(seasonYear) {
    const totalDays = getSeasonTotalDays(seasonYear);
    const seasonStart = makeLocalDate(seasonYear, 7, 1);
    const seasonEnd = makeLocalDate(seasonYear + 1, 6, 30);

    const candidates = [
      ...getInternationalTournamentsForCalendarYear(seasonYear),
      ...getInternationalTournamentsForCalendarYear(seasonYear + 1)
    ];

    const results = [];
    for (const t of candidates) {
      const sOff = dayOffsetFromJuly1(seasonYear, t.startDate);
      const eOff = dayOffsetFromJuly1(seasonYear, t.endDate);
      if (eOff < 0 || sOff >= totalDays) continue;

      const clampedStart = Math.max(0, sOff);
      const clampedEnd = Math.min(totalDays - 1, eOff);
      results.push({
        code: t.code,
        name: t.name,
        calYear: t.calYear,
        seasonTiming: t.seasonTiming,
        blocksClubMatches: t.blocksClubMatches,
        regions: t.regions,
        maxTeams: t.maxTeams,
        actualStartDate: t.startDate,
        actualEndDate: t.endDate,
        startOffset: clampedStart,
        endOffset: clampedEnd,
        startsInSeason: sOff >= 0 && sOff < totalDays,
        startDayOffset: sOff,
        endsInSeason: eOff >= 0 && eOff < totalDays,
        finalDayOffset: eOff,
        continuesFromPrevSeason: sOff < 0 && eOff >= 0,
        seasonStart,
        seasonEnd
      });
    }
    return results;
  }

  /**
   * 国際基準ウィンドウ準拠の代表ウィーク4窓を取得（すべて金曜〜火曜で土曜を必ず含む）
   */
  function getIntlWindows(seasonYear) {
    const defs = [
      { key: 'sep', sat: firstWeekdayOnOrAfter(seasonYear, 9, 4, 6) },
      { key: 'oct', sat: firstWeekdayOnOrAfter(seasonYear, 10, 9, 6) },
      { key: 'nov', sat: firstWeekdayOnOrAfter(seasonYear, 11, 13, 6) },
      { key: 'mar', sat: firstWeekdayOnOrAfter(seasonYear + 1, 3, 21, 6) }
    ];
    return defs.map(def => {
      const satOff = dayOffsetFromJuly1(seasonYear, def.sat);
      return {
        key: def.key,
        saturdayOffset: satOff,
        startOffset: satOff - 1, // 金曜
        endOffset: satOff + 3    // 火曜
      };
    });
  }

  /**
   * リーグの開幕土曜・最終節土曜の目標範囲を取得
   */
  function getLeagueSeasonBounds(seasonYear, totalRounds, countryCode = 'ENG') {
    const rounds = totalRounds || 38;
    const isD2 = rounds > 38;
    const cc = String(countryCode || 'ENG').toUpperCase();
    const isEsp42 = (cc === 'ESP' && rounds === 42);
    const isShort34 = (rounds <= 34);
    const hasPriorSummerMajor = (seasonYear % 4 === 2) || (seasonYear % 4 === 0);
    const hasNextSummerMajor = ((seasonYear + 1) % 4 === 2) || ((seasonYear + 1) % 4 === 0);

    let openDate;
    let closeDate;

    if (isShort34) {
      // 18クラブ制（GER / FRA：34節・冬期中断あり）は8月中下旬開幕〜5月中旬閉幕
      openDate = hasPriorSummerMajor
        ? firstWeekdayOnOrAfter(seasonYear, 8, 22, 6)
        : firstWeekdayOnOrAfter(seasonYear, 8, 15, 6);
      closeDate = hasNextSummerMajor
        ? firstWeekdayOnOrAfter(seasonYear + 1, 5, 14, 6)
        : firstWeekdayOnOrAfter(seasonYear + 1, 5, 16, 6);
    } else if (isEsp42) {
      // スペイン2部（42節・冬期中断あり）は8月中旬開幕〜5月中旬〜下旬閉幕
      openDate = firstWeekdayOnOrAfter(seasonYear, 8, 15, 6);
      closeDate = hasNextSummerMajor
        ? firstWeekdayOnOrAfter(seasonYear + 1, 5, 18, 6)
        : firstWeekdayOnOrAfter(seasonYear + 1, 5, 23, 6);
    } else if (isD2) {
      // イングランド2〜4部（46節）は直前夏大会の有無を問わず8月第2土曜（8/8〜14）開幕で余裕を確保
      openDate = firstWeekdayOnOrAfter(seasonYear, 8, 8, 6);
      // 2部は5月上旬（5/2〜5/8の土曜）
      closeDate = firstWeekdayOnOrAfter(seasonYear + 1, 5, 2, 6);
    } else {
      openDate = hasPriorSummerMajor
        ? firstWeekdayOnOrAfter(seasonYear, 8, 22, 6)
        : firstWeekdayOnOrAfter(seasonYear, 8, 15, 6);
      // 1部は通常5月第3〜4週（5/18〜5/24）、次夏に大会があれば5月第3週（5/14〜5/20）
      closeDate = hasNextSummerMajor
        ? firstWeekdayOnOrAfter(seasonYear + 1, 5, 14, 6)
        : firstWeekdayOnOrAfter(seasonYear + 1, 5, 18, 6);
    }

    return {
      isD2,
      hasPriorSummerMajor,
      hasNextSummerMajor,
      openDate,
      closeDate,
      openOffset: dayOffsetFromJuly1(seasonYear, openDate),
      closeOffset: dayOffsetFromJuly1(seasonYear, closeDate)
    };
  }

  /**
   * 指定日が既存試合と最低 minDiff 日（既定3日=中2日）離れているか検査
   */
  function isRestGapOk(dayIndex, occupiedDayIndices, minDiff = 3) {
    if (!occupiedDayIndices) return true;
    if (occupiedDayIndices instanceof Set) {
      for (const other of occupiedDayIndices) {
        if (Math.abs(dayIndex - other) < minDiff) return false;
      }
      return true;
    }
    for (let i = 0; i < occupiedDayIndices.length; i++) {
      if (Math.abs(dayIndex - occupiedDayIndices[i]) < minDiff) return false;
    }
    return true;
  }

  /**
   * 週番号（月曜始まり、オフセット0=7/1の曜日を利用して均一に週分割）
   */
  function getWeekIndex(seasonYear, offset) {
    const july1Dow = makeLocalDate(seasonYear, 7, 1).getDay(); // 0=日..6=土
    const monBased = (july1Dow + 6) % 7; // 月=0..日=6
    return Math.floor((offset + monBased) / 7);
  }

  /**
   * シーズン全体の全スロット計画（代表ウィーク・国際大会・WCT・E-CUP等国内杯・L-CUP・欧州コンペ・リーグ戦）を算出
   * すべての試合間で最低中2日（日付差>=3日）、代表ウィーク/夏大会中の公式戦ゼロを保証する
   */
  function planSeasonSlots(seasonYear, totalRounds = 38, options = {}) {
    const targetRounds = totalRounds || 38;
    const countryCode = String(options.countryCode || 'ENG').toUpperCase();
    const hasLeagueCup = options.hasLeagueCup !== undefined ? Boolean(options.hasLeagueCup) : (countryCode === 'ENG');
    const hasWinterBreak = options.hasWinterBreak !== undefined ? Boolean(options.hasWinterBreak) : (countryCode !== 'ENG');
    const hasEft = options.hasEft !== undefined ? Boolean(options.hasEft) : (countryCode === 'ENG');
    const defaultCupCodeMap = { ENG: 'E-CUP', ESP: 'S-CUP', ITA: 'I-CUP', GER: 'G-CUP', FRA: 'F-CUP' };
    const domesticCupCode = options.domesticCupCode || defaultCupCodeMap[countryCode] || 'E-CUP';
    const isD2 = targetRounds > 38;
    const playerEuroCompKey = options.playerEuroCompKey || 'championsCup';
    const playerEuroCode =
      playerEuroCompKey === 'europaCup' ? 'EPC' :
      playerEuroCompKey === 'conferenceCup' ? 'ECS' : 'ECT';

    const totalDays = getSeasonTotalDays(seasonYear);
    const dayDates = new Array(totalDays);
    for (let o = 0; o < totalDays; o++) {
      dayDates[o] = makeLocalDate(seasonYear, 7, 1 + o);
    }

    const intlWindows = getIntlWindows(seasonYear);
    const tournaments = getSeasonTournaments(seasonYear);
    const bounds = getLeagueSeasonBounds(seasonYear, targetRounds, countryCode);

    // 1. 禁止日（代表ウィーク・夏国際大会期間・冬期中断期間）および冬大会期間を収集
    const blockedSet = new Set();
    const intlBreakSet = new Set();
    const summerTournamentSet = new Set();
    const winterTournamentSet = new Set();
    const winterBreakSet = new Set();

    for (const w of intlWindows) {
      for (let o = w.startOffset; o <= w.endOffset; o++) {
        if (o >= 0 && o < totalDays) {
          intlBreakSet.add(o);
          blockedSet.add(o);
        }
      }
    }

    for (const t of tournaments) {
      for (let o = t.startOffset; o <= t.endOffset; o++) {
        if (t.blocksClubMatches) {
          summerTournamentSet.add(o);
          blockedSet.add(o);
        } else {
          winterTournamentSet.add(o);
        }
      }
    }

    let winterBreakEndDate = makeLocalDate(seasonYear + 1, 1, 1);
    if (hasWinterBreak) {
      const wbStartPair = Array.isArray(options.winterBreakStart) ? options.winterBreakStart : (countryCode === 'GER' ? [12, 22] : [12, 23]);
      const wbEndPair = Array.isArray(options.winterBreakEnd) ? options.winterBreakEnd : (countryCode === 'GER' ? [1, 8] : [1, 1]);
      const wbStart = dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, wbStartPair[0], wbStartPair[1]));
      winterBreakEndDate = makeLocalDate(seasonYear + 1, wbEndPair[0], wbEndPair[1]);
      const wbEnd = dayOffsetFromJuly1(seasonYear, winterBreakEndDate);
      for (let o = wbStart; o <= wbEnd; o++) {
        if (o >= 0 && o < totalDays) {
          winterBreakSet.add(o);
          blockedSet.add(o);
        }
      }
    }

    const playerDivOpt = options.playerDivision || 'd1';
    const playerHasEuro = options.playerHasEuro !== undefined ? Boolean(options.playerHasEuro) : Boolean(options.playerEuroCompKey);

    // 予約済み全試合（中2日チェック・同一日衝突チェック用）
    const occupied = new Set();
    const euroDaySet = new Set();
    const euroOccupiedWeeks = new Set();
    const ncupOccupiedWeeks = new Set();
    const lcupOccupiedWeeks = new Set();

    // 2a. 冬期中断明け最初の週末をリーグ再開戦として最優先予約（カップ戦に奪われて再開が1月中旬以降へズレるのを防ぐ）
    let winterRestartOff = -1;
    if (hasWinterBreak) {
      const restartEarliest = makeLocalDate(winterBreakEndDate.getFullYear(), winterBreakEndDate.getMonth() + 1, winterBreakEndDate.getDate() + 1);
      const firstSatAfter = firstWeekdayOnOrAfter(restartEarliest.getFullYear(), restartEarliest.getMonth() + 1, restartEarliest.getDate(), 6);
      const firstSatOff = dayOffsetFromJuly1(seasonYear, firstSatAfter);
      if (firstSatOff >= 0 && firstSatOff < totalDays && !blockedSet.has(firstSatOff)) {
        winterRestartOff = firstSatOff;
        occupied.add(winterRestartOff);
      }
    }

    // 2b. 国内カップ（週末・土曜開催の5ラウンド: R32, R16, QF, SF, FINAL）を予約
    // D1なら最終節の1週前がFINAL。D2ならD2最終節(5/2-8)の翌週土曜(5/9-15)がFINAL
    const ncupFinalSatOffset = isD2
      ? dayOffsetFromJuly1(seasonYear, firstWeekdayOnOrAfter(seasonYear + 1, 5, 9, 6))
      : bounds.closeOffset - 7;

    const r32EarliestDay = hasWinterBreak
      ? Math.max(10, (winterRestartOff !== -1 ? dayDates[winterRestartOff].getDate() + 7 : winterBreakEndDate.getDate() + 7))
      : 4;
    const ncupTargets = !hasLeagueCup ? [
      { roundKey: 'R32', label: `${domesticCupCode} 2回戦`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 1, r32EarliestDay, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 1, r32EarliestDay, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 1, Math.min(28, r32EarliestDay + 14), 6) },
      { roundKey: 'R16', label: `${domesticCupCode} 3回戦`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 2, 7, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 1, 31, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 2, 16, 6) },
      { roundKey: 'QF', label: `${domesticCupCode} 準々決勝`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 3, 7, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 2, 28, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 3, 21, 6) },
      { roundKey: 'SF', label: `${domesticCupCode} 準決勝`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 4, 18, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 4, 10, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 4, 27, 6) },
      { roundKey: 'FINAL', label: `${domesticCupCode} 決勝`, targetDate: dayDates[ncupFinalSatOffset], minSat: makeLocalDate(seasonYear + 1, 5, 2), maxSat: makeLocalDate(seasonYear + 1, 5, 23) }
    ] : [
      { roundKey: 'R32', label: `${domesticCupCode} 4回戦`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 1, 4, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 1, 4, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 1, 14, 6) },
      { roundKey: 'R16', label: `${domesticCupCode} 5回戦`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 2, 7, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 1, 31, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 2, 16, 6) },
      { roundKey: 'QF', label: `${domesticCupCode} 準々決勝`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 3, 7, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 2, 28, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 3, 21, 6) },
      { roundKey: 'SF', label: `${domesticCupCode} 準決勝`, targetDate: firstWeekdayOnOrAfter(seasonYear + 1, 4, 18, 6), minSat: firstWeekdayOnOrAfter(seasonYear + 1, 4, 10, 6), maxSat: firstWeekdayOnOrAfter(seasonYear + 1, 4, 27, 6) },
      { roundKey: 'FINAL', label: `${domesticCupCode} 決勝`, targetDate: dayDates[ncupFinalSatOffset], minSat: makeLocalDate(seasonYear + 1, 5, 2), maxSat: makeLocalDate(seasonYear + 1, 5, 23) }
    ];

    const ncupSlots = [];
    let prevNcupOff = -1;
    for (const nt of ncupTargets) {
      const idealOff = dayOffsetFromJuly1(seasonYear, nt.targetDate);
      const minOff = Math.max(prevNcupOff + 7, dayOffsetFromJuly1(seasonYear, nt.minSat));
      const maxOff = Math.min(totalDays - 1, dayOffsetFromJuly1(seasonYear, nt.maxSat));
      let bestOff = -1;
      let bestDist = 9999;
      for (let o = minOff; o <= maxOff; o++) {
        if (dayDates[o].getDay() !== 6) continue;
        if (blockedSet.has(o)) continue;
        if (!isRestGapOk(o, occupied, 3)) continue;
        // D2最終節と同日にはしない
        if (o === bounds.closeOffset) continue;
        const dist = Math.abs(o - idealOff);
        if (dist < bestDist) {
          bestDist = dist;
          bestOff = o;
        }
      }
      if (bestOff === -1) {
        // フォールバック：期間内で空いている土曜
        for (let o = prevNcupOff + 7; o < totalDays; o++) {
          if (dayDates[o].getDay() === 6 && !blockedSet.has(o) && o !== bounds.closeOffset && isRestGapOk(o, occupied, 3)) {
            bestOff = o;
            break;
          }
        }
      }
      if (bestOff !== -1) {
        occupied.add(bestOff);
        ncupOccupiedWeeks.add(getWeekIndex(seasonYear, bestOff));
        prevNcupOff = bestOff;
        ncupSlots.push({
          dayIndex: bestOff,
          compType: 'nationalCup',
          roundKey: nt.roundKey,
          label: nt.label,
          code: domesticCupCode
        });
      }
    }

    // 3. Festive リーグ節（12/26 ボクシングデー・1/1 元日）と 開幕土曜・最終節土曜の予約
    const boxingOff = dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 26));
    const newYearOff = dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 1));
    const fixedLeagueOffsets = new Set([bounds.openOffset, bounds.closeOffset]);
    if (winterRestartOff !== -1) {
      fixedLeagueOffsets.add(winterRestartOff);
    }
    if (!hasWinterBreak) {
      if (!blockedSet.has(boxingOff) && isRestGapOk(boxingOff, occupied, 3)) {
        fixedLeagueOffsets.add(boxingOff);
      }
      if (!blockedSet.has(newYearOff) && isRestGapOk(newYearOff, occupied, 3)) {
        fixedLeagueOffsets.add(newYearOff);
      }
    }
    for (const fl of fixedLeagueOffsets) {
      occupied.add(fl);
    }

    // 4. 欧州コンペ（MD1〜MD8, PO 2戦, R16 2戦, QF 2戦, SF 2戦, FINAL）17スロット
    // ECT = 火・水 ([2, 3]), 決勝は土曜（D1最終節の翌週土曜）
    // EPC / ECS = 木 ([4]), 決勝は水曜（EPC=D1最終節の週または翌週、ECS=翌週水曜）
    const isThursdayEuro = (playerEuroCompKey === 'europaCup' || playerEuroCompKey === 'conferenceCup');
    const euroLeagueDows = isThursdayEuro ? [4] : [2, 3];

    // 基準となるD1最終節オフセット（D2参加クラブであっても欧州戦決勝は5月第4〜最終週基準）
    const hasNextSummerMajor = bounds.hasNextSummerMajor;
    const d1CloseForEuro = isD2
      ? dayOffsetFromJuly1(seasonYear, hasNextSummerMajor
          ? firstWeekdayOnOrAfter(seasonYear + 1, 5, 14, 6)
          : firstWeekdayOnOrAfter(seasonYear + 1, 5, 18, 6))
      : bounds.closeOffset;

    const sepSat = intlWindows[0].saturdayOffset;
    const octSat = intlWindows[1].saturdayOffset;
    const novSat = intlWindows[2].saturdayOffset;
    const marSat = intlWindows[3].saturdayOffset;

    const isEcsPlayer = (playerEuroCompKey === 'conferenceCup');
    // 各ラウンドの理想基準日（すべて代表ウィークとの位置関係・月第n週に基づく）
    // ECT / EPC: 全8節（9月中旬〜1月末）
    // ECS (現実のECL準拠): 全6節（10月上旬〜12月中旬の木曜、9月MD1前・1月MD7/8は空き週）
    const ectEpcLeagueDefs = [
      { compType: 'euroLeaguePhase', md: 1, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD1`, targetOff: sepSat + 10, minOff: sepSat + 7, maxOff: octSat - 10, dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 2, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD2`, targetOff: octSat - 10, minOff: sepSat + 14, maxOff: octSat - 3, dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 3, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD3`, targetOff: octSat + 10, minOff: octSat + 6, maxOff: novSat - 10, dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 4, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD4`, targetOff: novSat - 10, minOff: octSat + 13, maxOff: novSat - 3, dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 5, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD5`, targetOff: novSat + 10, minOff: novSat + 6, maxOff: boxingOff - 14, dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 6, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD6`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 10)), minOff: novSat + 13, maxOff: boxingOff - 5, dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 7, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD7`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 21)), minOff: newYearOff + 14, maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 25)), dows: euroLeagueDows },
      { compType: 'euroLeaguePhase', md: 8, cupLeg: null, euroCompKeys: ['championsCup', 'europaCup'], label: `${playerEuroCode} MD8`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 28)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 24)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 1)), dows: euroLeagueDows }
    ];
    const ecsLeagueDefs = [
      { compType: 'euroLeaguePhase', md: 1, cupLeg: null, euroCompKeys: ['conferenceCup'], label: `${playerEuroCode} MD1`, targetOff: octSat - 10, minOff: sepSat + 14, maxOff: octSat - 3, dows: [4] },
      { compType: 'euroLeaguePhase', md: 2, cupLeg: null, euroCompKeys: ['conferenceCup'], label: `${playerEuroCode} MD2`, targetOff: octSat + 10, minOff: octSat + 6, maxOff: novSat - 10, dows: [4] },
      { compType: 'euroLeaguePhase', md: 3, cupLeg: null, euroCompKeys: ['conferenceCup'], label: `${playerEuroCode} MD3`, targetOff: novSat - 10, minOff: octSat + 13, maxOff: novSat - 3, dows: [4] },
      { compType: 'euroLeaguePhase', md: 4, cupLeg: null, euroCompKeys: ['conferenceCup'], label: `${playerEuroCode} MD4`, targetOff: novSat + 10, minOff: novSat + 6, maxOff: boxingOff - 14, dows: [4] },
      { compType: 'euroLeaguePhase', md: 5, cupLeg: null, euroCompKeys: ['conferenceCup'], label: `${playerEuroCode} MD5`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 10)), minOff: novSat + 13, maxOff: boxingOff - 10, dows: [4] },
      { compType: 'euroLeaguePhase', md: 6, cupLeg: null, euroCompKeys: ['conferenceCup'], label: `${playerEuroCode} MD6`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 17)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 12)), maxOff: boxingOff - 4, dows: [4] }
    ];
    const euroPlanDefs = [
      ...(isEcsPlayer ? ecsLeagueDefs : ectEpcLeagueDefs),
      { compType: 'euroPlayoff', roundKey: null, cupLeg: 1, label: `${playerEuroCode} PO 第1戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 11)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 3)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 18)), dows: euroLeagueDows },
      { compType: 'euroPlayoff', roundKey: null, cupLeg: 2, label: `${playerEuroCode} PO 第2戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 18)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 10)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 26)), dows: euroLeagueDows },
      { compType: playerEuroCompKey, roundKey: 'R16', cupLeg: 1, label: `${playerEuroCode} 決勝T 1回戦 第1戦`, targetOff: marSat - 17, minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 24)), maxOff: marSat - 10, dows: euroLeagueDows },
      { compType: playerEuroCompKey, roundKey: 'R16', cupLeg: 2, label: `${playerEuroCode} 決勝T 1回戦 第2戦`, targetOff: marSat - 10, minOff: marSat - 17, maxOff: marSat - 3, dows: euroLeagueDows },
      { compType: playerEuroCompKey, roundKey: 'QF', cupLeg: 1, label: `${playerEuroCode} 準々決勝 第1戦`, targetOff: marSat + 11, minOff: marSat + 6, maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 4, 15)), dows: euroLeagueDows },
      { compType: playerEuroCompKey, roundKey: 'QF', cupLeg: 2, label: `${playerEuroCode} 準々決勝 第2戦`, targetOff: marSat + 18, minOff: marSat + 13, maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 4, 23)), dows: euroLeagueDows },
      { compType: playerEuroCompKey, roundKey: 'SF', cupLeg: 1, label: `${playerEuroCode} 準決勝 第1戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 4, 29)), minOff: marSat + 20, maxOff: d1CloseForEuro - 15, dows: euroLeagueDows },
      { compType: playerEuroCompKey, roundKey: 'SF', cupLeg: 2, label: `${playerEuroCode} 準決勝 第2戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 5, 6)), minOff: marSat + 27, maxOff: d1CloseForEuro - 8, dows: euroLeagueDows },
      {
        compType: playerEuroCompKey,
        roundKey: 'FINAL',
        cupLeg: null,
        label: `${playerEuroCode} 決勝`,
        targetOff: playerEuroCompKey === 'championsCup'
          ? d1CloseForEuro + 7
          : (playerEuroCompKey === 'europaCup' ? d1CloseForEuro + 4 : d1CloseForEuro + 11),
        minOff: d1CloseForEuro + 3,
        maxOff: Math.min(totalDays - 1, d1CloseForEuro + 21),
        dows: playerEuroCompKey === 'championsCup' ? [6] : [3]
      }
    ];

    // 欧州木曜戦が入った週の週末を日曜に移した際、日曜がその後の代表ウィーク（金〜火）と被らないよう
    // 「木曜日の3日後（日曜）が代表ウィークや国内カップ戦でないこと」も保証する
    const isEuroCandidateValid = (o, prevEuroOff, dows) => {
      if (o <= prevEuroOff || o < 0 || o >= totalDays) return false;
      if (!dows.includes(dayDates[o].getDay())) return false;
      if (blockedSet.has(o)) return false;
      if (!isRestGapOk(o, occupied, 3)) return false;
      // Festive近接期間（12/23〜1/3）のミッドウィークは避ける
      if (o >= boxingOff - 3 && o <= newYearOff + 2) return false;
      const wIdx = getWeekIndex(seasonYear, o);
      if (euroOccupiedWeeks.has(wIdx)) return false;
      // 同一週にすでに国内カップ戦がある場合：木曜欧州戦＋土曜国内カップ戦は中1日(差2日)になりNG
      if (ncupOccupiedWeeks.has(wIdx)) return false;
      // 木曜欧州戦の場合、その週の日曜(o+3)に代表ウィーク(金曜開始)が重ならないようにする
      if (dayDates[o].getDay() === 4 && blockedSet.has(o + 3)) return false;
      // さらに木曜欧州戦の翌週火曜等に代表ウィークが終わったばかりという関係はOKだが、直前の火水と衝突しないよう確認
      return true;
    };

    const euroSlots = [];
    const thursdayLeagueSundays = new Set(); // 木曜欧州戦の週にリーグを日曜へ寄せるためのマップ
    let prevEuroOff = -1;

    for (const ep of euroPlanDefs) {
      let bestOff = -1;
      let bestDist = 9999;
      for (let o = Math.max(prevEuroOff + 1, ep.minOff); o <= Math.min(totalDays - 1, ep.maxOff); o++) {
        if (!isEuroCandidateValid(o, prevEuroOff, ep.dows)) continue;
        // 前の欧州戦から最低6日は離す（同一週や連日防止）
        if (prevEuroOff !== -1 && o - prevEuroOff < 6) continue;
        const dist = Math.abs(o - ep.targetOff);
        if (dist < bestDist) {
          bestDist = dist;
          bestOff = o;
        }
      }
      // 緩和検索（範囲外でも条件を満たす最近傍）
      if (bestOff === -1) {
        for (let o = Math.max(prevEuroOff + 6, bounds.openOffset + 7); o < totalDays; o++) {
          if (!isEuroCandidateValid(o, prevEuroOff, ep.dows)) continue;
          const dist = Math.abs(o - ep.targetOff);
          if (dist < bestDist) {
            bestDist = dist;
            bestOff = o;
          }
        }
      }
      if (bestOff !== -1) {
        occupied.add(bestOff);
        euroDaySet.add(bestOff);
        const wIdx = getWeekIndex(seasonYear, bestOff);
        euroOccupiedWeeks.add(wIdx);
        prevEuroOff = bestOff;
        if (dayDates[bestOff].getDay() === 4 && bestOff + 3 < totalDays) {
          // この週の週末リーグ候補は土曜(o+2)ではなく日曜(o+3)を使う
          thursdayLeagueSundays.add(wIdx);
        }
        euroSlots.push({
          dayIndex: bestOff,
          compType: ep.compType,
          roundKey: ep.roundKey || null,
          cupLeg: ep.cupLeg || null,
          euroMd: ep.md || null,
          euroCompKeys: Array.isArray(ep.euroCompKeys) ? ep.euroCompKeys.slice() : null,
          label: ep.label,
          code: playerEuroCode
        });
      }
    }

    // 4.5 プレイヤー参加外（または別フォーマット）の欧州リーグフェーズ裏進行スロット
    // - ECS出場時: 裏で ECT/EPC の全8節（9月中旬〜1月末）を独立進行
    // - ECT/EPC出場時・不出場時: 裏で ECS の全6節（10月上旬〜12月中旬）を独立進行
    const bgEuroLeagueDefs = isEcsPlayer ? ectEpcLeagueDefs : ecsLeagueDefs;
    const backgroundEuroLeagueSlots = [];
    let prevBgEuroOff = -1;
    for (const bgDef of bgEuroLeagueDefs) {
      let chosenOff = Math.max(prevBgEuroOff + 1, Math.min(totalDays - 1, bgDef.targetOff));
      // 理想日に近い木曜（ECS）または水曜（ECT/EPC）へスナップ
      const prefDow = isEcsPlayer ? 3 : 4;
      let snapped = -1;
      let bestDist = 9999;
      for (let o = Math.max(prevBgEuroOff + 1, bgDef.minOff); o <= Math.min(totalDays - 1, bgDef.maxOff); o++) {
        if (dayDates[o].getDay() !== prefDow) continue;
        const d = Math.abs(o - bgDef.targetOff);
        if (d < bestDist) {
          bestDist = d;
          snapped = o;
        }
      }
      if (snapped !== -1) chosenOff = snapped;
      prevBgEuroOff = chosenOff;
      backgroundEuroLeagueSlots.push({
        dayIndex: chosenOff,
        compType: 'euroLeaguePhase',
        roundKey: null,
        cupLeg: null,
        euroMd: bgDef.md,
        euroCompKeys: Array.isArray(bgDef.euroCompKeys) ? bgDef.euroCompKeys.slice() : null
      });
    }

    // 5. L-CUP（6スロット: R32, R16, QF, SF第1戦, SF第2戦, FINAL）
    // R32〜SFは火・水曜（欧州戦・代表ウィークのない週）、FINALは2月下旬〜3月上旬の週末（日曜または土曜）
    const lcupTargets = [
      { roundKey: 'R32', cupLeg: null, label: 'L-CUP 4回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 9, 23)), minOff: bounds.openOffset + 10, maxOff: novSat - 14, dows: [2, 3] },
      { roundKey: 'R16', cupLeg: null, label: 'L-CUP 5回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 10, 28)), minOff: sepSat + 14, maxOff: boxingOff - 21, dows: [2, 3] },
      { roundKey: 'QF', cupLeg: null, label: 'L-CUP 準々決勝', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 16)), minOff: novSat + 7, maxOff: boxingOff - 3, dows: [2, 3] },
      { roundKey: 'SF', cupLeg: 1, label: 'L-CUP 準決勝 第1戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 10)), minOff: newYearOff + 5, maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 20)), dows: [2, 3] },
      { roundKey: 'SF', cupLeg: 2, label: 'L-CUP 準決勝 第2戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 4)), minOff: newYearOff + 14, maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 20)), dows: [2, 3] },
      { roundKey: 'FINAL', cupLeg: null, label: 'L-CUP 決勝', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 28)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 18)), maxOff: marSat - 4, dows: [0, 6, 3, 2] }
    ];

    const lcupSlots = [];
    let prevLcupOff = -1;
    for (const lt of (hasLeagueCup ? lcupTargets : [])) {
      let bestOff = -1;
      let bestScore = 999999;
      for (let o = Math.max(prevLcupOff + 6, lt.minOff); o <= Math.min(totalDays - 1, lt.maxOff); o++) {
        const dow = dayDates[o].getDay();
        if (!lt.dows.includes(dow)) continue;
        if (blockedSet.has(o)) continue;
        if (!isRestGapOk(o, occupied, 3)) continue;
        if (o >= boxingOff - 2 && o <= newYearOff + 2) continue;
        const wIdx = getWeekIndex(seasonYear, o);
        if (lt.roundKey !== 'FINAL') {
          if (euroOccupiedWeeks.has(wIdx) || lcupOccupiedWeeks.has(wIdx)) continue;
          // 木曜欧州戦や国内カップ戦と週が被る場合、中2日はチェック済みだが同週1ミッドウィーク制約を優先
          if (ncupOccupiedWeeks.has(wIdx)) continue;
        } else {
          // FINAL は日曜（または土曜）を強く優先（週末に国内カップ戦もリーグも置かないようにできる）
          if (ncupOccupiedWeeks.has(wIdx)) continue;
        }
        const dowPenalty = lt.roundKey === 'FINAL' ? (dow === 0 ? 0 : (dow === 6 ? 1 : 50)) : (dow === 3 ? 0 : 2);
        const score = Math.abs(o - lt.targetOff) + dowPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestOff = o;
        }
      }
      if (bestOff === -1) {
        for (let o = Math.max(prevLcupOff + 7, bounds.openOffset + 7); o < bounds.closeOffset; o++) {
          const dow = dayDates[o].getDay();
          if (![2, 3, 0, 6].includes(dow)) continue;
          if (blockedSet.has(o) || !isRestGapOk(o, occupied, 3)) continue;
          const wIdx = getWeekIndex(seasonYear, o);
          if (euroOccupiedWeeks.has(wIdx) || lcupOccupiedWeeks.has(wIdx) || ncupOccupiedWeeks.has(wIdx)) continue;
          bestOff = o;
          break;
        }
      }
      if (bestOff !== -1) {
        occupied.add(bestOff);
        lcupOccupiedWeeks.add(getWeekIndex(seasonYear, bestOff));
        prevLcupOff = bestOff;
        lcupSlots.push({
          dayIndex: bestOff,
          compType: 'leagueCup',
          roundKey: lt.roundKey,
          cupLeg: lt.cupLeg || null,
          label: lt.label,
          code: 'L-CUP'
        });
      }
    }

    // 6. プレシーズン親善杯（WCT、全3試合）
    // 通常年: 7/15〜7/21 の土曜から3週連続。夏大会が7月に跨る年: 夏大会最終日+3日以降〜開幕-3日までに3試合。
    const wctSlots = [];
    let wctEarliest = dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 7, 15));
    for (const t of tournaments) {
      if (t.blocksClubMatches && t.startOffset <= 30) {
        wctEarliest = Math.max(wctEarliest, t.endOffset + 3);
      }
    }
    const wctLatest = bounds.openOffset - 3;

    // まず土曜のみで3試合取れるか試す
    const satWctCandidates = [];
    for (let o = wctEarliest; o <= wctLatest; o++) {
      if (dayDates[o].getDay() === 6 && !blockedSet.has(o) && isRestGapOk(o, occupied, 3)) {
        satWctCandidates.push(o);
      }
    }
    let chosenWct = [];
    if (satWctCandidates.length >= 3) {
      chosenWct = satWctCandidates.slice(0, 3);
    } else {
      // 夏大会が7月下旬まで伸びた年向け：土曜＋水曜で中2日以上確保して3日選ぶ
      const pool = [];
      for (let o = wctEarliest; o <= wctLatest; o++) {
        if (!blockedSet.has(o) && [6, 3, 0, 2, 4].includes(dayDates[o].getDay()) && isRestGapOk(o, occupied, 3)) {
          if (pool.every(p => Math.abs(o - p) >= 3)) {
            pool.push(o);
          }
        }
      }
      // なるべく間隔が空くよう先頭/中間/末尾または頭から3つ
      if (pool.length >= 3) {
        chosenWct = pool.slice(0, 3);
      }
    }
    const wctLabels = ['WCT 第1戦', 'WCT 第2戦', 'WCT 決勝戦'];
    chosenWct.forEach((off, idx) => {
      occupied.add(off);
      wctSlots.push({
        dayIndex: off,
        compType: 'preseasonCup',
        preseasonRound: idx + 1,
        label: wctLabels[idx],
        code: 'WCT'
      });
    });

    // 7. リーグ戦（38節 または 46節）の割当
    // fixedLeagueOffsets にすでに 開幕土曜・最終節土曜・12/26・1/1 が入っている
    const leagueSet = new Set(fixedLeagueOffsets);

    // 開幕〜最終節の間で、週末スロット（木曜欧州戦の週は日曜、それ以外は土曜）を収集
    const weekendCandidates = [];
    const seenWeeks = new Set();
    for (let o = bounds.openOffset + 1; o < bounds.closeOffset; o++) {
      const wIdx = getWeekIndex(seasonYear, o);
      if (seenWeeks.has(wIdx)) continue;

      const preferSunday = thursdayLeagueSundays.has(wIdx);
      const targetDow = preferSunday ? 0 : 6;
      if (dayDates[o].getDay() !== targetDow) continue;

      // すでにその週の国内カップ戦や L-CUP FINAL があるならその週末はリーグなし
      if (ncupOccupiedWeeks.has(wIdx)) continue;
      const hasWeekendLcupFinal = lcupSlots.some(s => s.roundKey === 'FINAL' && getWeekIndex(seasonYear, s.dayIndex) === wIdx && (dayDates[s.dayIndex].getDay() === 0 || dayDates[s.dayIndex].getDay() === 6));
      if (hasWeekendLcupFinal) continue;

      if (blockedSet.has(o)) continue;
      if (!isRestGapOk(o, occupied, 3)) continue;

      seenWeeks.add(wIdx);
      weekendCandidates.push(o);
    }

    // 必要数と週末候補の比較
    const neededAfterFixed = targetRounds - leagueSet.size;
    if (weekendCandidates.length >= neededAfterFixed) {
      // 週末候補が余る年（例：次夏大会がなく最終節が遅い年）は均等に間引いて最終節を固定
      if (weekendCandidates.length === neededAfterFixed) {
        for (const o of weekendCandidates) {
          leagueSet.add(o);
          occupied.add(o);
        }
      } else {
        const dropCount = weekendCandidates.length - neededAfterFixed;
        const dropIndices = new Set();
        for (let k = 1; k <= dropCount; k++) {
          const idx = Math.floor((k * weekendCandidates.length) / (dropCount + 1));
          dropIndices.add(idx);
        }
        weekendCandidates.forEach((o, idx) => {
          if (!dropIndices.has(idx)) {
            leagueSet.add(o);
            occupied.add(o);
          }
        });
      }
    } else {
      // まず使える週末候補をすべて採用
      for (const o of weekendCandidates) {
        leagueSet.add(o);
        occupied.add(o);
      }
    }

    // まだ節数が足りない場合（通常年の1〜3週＋D2 46節の10〜14週）はミッドウィーク（水曜優先、次点火曜）を追加
    // ※プレイヤーが欧州不参加(!playerHasEuro)の場合は、自クラブの試合でない欧州戦週をまたいで配置可（カレンダー日自体は!euroDaySetで回避）
    const leagueGapOccupied = new Set(leagueSet);
    for (const s of ncupSlots) leagueGapOccupied.add(s.dayIndex);
    for (const s of lcupSlots) leagueGapOccupied.add(s.dayIndex);
    for (const s of wctSlots) leagueGapOccupied.add(s.dayIndex);
    if (playerHasEuro) {
      for (const eo of euroDaySet) leagueGapOccupied.add(eo);
    }

    if (leagueSet.size < targetRounds) {
      const midweekCandidates = [];
      // 国内カップ戦準決勝・決勝で週末リーグが休みになる週は、欧州戦準決勝がなければミッドウィーク開催を積極的に開放
      const ncupLateWeeks = new Set(
        ncupSlots
          .filter(s => s.roundKey === 'SF' || s.roundKey === 'FINAL')
          .map(s => getWeekIndex(seasonYear, s.dayIndex))
      );
      for (let o = bounds.openOffset + 3; o < bounds.closeOffset - 2; o++) {
        const dow = dayDates[o].getDay();
        if (dow !== 3 && dow !== 2) continue;
        if (blockedSet.has(o) || euroDaySet.has(o)) continue;
        // ① D1はFestive期間（12/22〜1/4）にボクシングデー・元日と中2〜3日で重なるミッドウィーク追加を禁止
        if (!isD2 && o >= boxingOff - 4 && o <= newYearOff + 3) continue;
        if (!isRestGapOk(o, leagueGapOccupied, 3)) continue;
        const wIdx = getWeekIndex(seasonYear, o);
        // すでに同週に（欧州参加時の）欧州戦・L-CUPのミッドウィーク試合があれば避ける
        if (lcupOccupiedWeeks.has(wIdx)) continue;
        if (playerHasEuro && euroOccupiedWeeks.has(wIdx)) continue;
        // 同一週に複数ミッドウィークを入れない
        const month = dayDates[o].getMonth() + 1;
        const dayOfM = dayDates[o].getDate();
        // ② D1は春先（3〜5月上旬）と12月上旬を優先し年末年始の偏重を解消、D2〜D4は10〜4月を均等活用
        let priority = 0;
        if (!isD2) {
          if ((month === 12 && dayOfM <= 15) || [3, 4].includes(month) || (month === 5 && o <= bounds.closeOffset - 6)) {
            priority += 100;
          } else if ([2, 11].includes(month) || (month === 1 && dayOfM >= 12)) {
            priority += 70;
          } else if (month === 10) {
            priority += 30;
          } else if (month === 8 || (month === 9 && dayOfM <= 6)) {
            // 8月〜9月第1週は開幕直後・代表ウィーク直前のためミッドウィーク追加を抑える
            priority -= 60;
          }
          // ③ 国内カップ戦準決勝・決勝週の空きミッドウィークにボーナス
          if (ncupLateWeeks.has(wIdx)) priority += 20;
        } else {
          if ([10, 11, 12, 1, 2, 3, 4].includes(month)) priority += 100;
          else if (month === 9 && dayOfM >= 20) priority += 20;
          else if (month === 8 || (month === 9 && dayOfM < 20)) priority -= 50;
        }
        if (dow === 3) priority += 10; // 水曜優先
        midweekCandidates.push({ o, wIdx, month, priority });
      }

      // 同一週内で最良の1日（水曜優先）だけ残す
      const byWeek = new Map();
      for (const cand of midweekCandidates) {
        const prev = byWeek.get(cand.wIdx);
        if (!prev || cand.priority > prev.priority) {
          byWeek.set(cand.wIdx, cand);
        }
      }
      const uniqueWeekCands = Array.from(byWeek.values()).sort((a, b) => a.o - b.o);

      const needMid = targetRounds - leagueSet.size;
      // D1は全有効候補から月1ミッドウィーク上限で分散取得、D2は従来通り高優先月優先
      const highTier = !isD2
        ? uniqueWeekCands.filter(c => c.priority >= 70)
        : uniqueWeekCands.filter(c => c.priority >= 50);
      const lowTier = !isD2
        ? uniqueWeekCands.filter(c => c.priority >= 0 && c.priority < 70)
        : uniqueWeekCands.filter(c => c.priority < 50);

      const pickEvenly = (pool, count) => {
        if (count <= 0 || pool.length === 0) return [];
        if (pool.length <= count) return [...pool];
        const picked = [];
        for (let k = 0; k < count; k++) {
          const idx = Math.floor(((k + 0.5) * pool.length) / count);
          picked.push(pool[idx]);
        }
        return picked;
      };

      // D1では同じ月にミッドウィークリーグ戦を2試合以上集中させない（月1節上限）
      const usedMidweekMonths = new Set();
      const tryAddMidweekCand = (c, enforceMonthlyCap) => {
        if (leagueSet.size >= targetRounds) return false;
        if (enforceMonthlyCap && !isD2 && usedMidweekMonths.has(c.month)) return false;
        if (!isRestGapOk(c.o, leagueGapOccupied, 3)) return false;
        leagueSet.add(c.o);
        occupied.add(c.o);
        leagueGapOccupied.add(c.o);
        usedMidweekMonths.add(c.month);
        return true;
      };

      // 第1パス：月1節上限を守りつつ、優先度順→均等分散で取得
      const highSortedByPrio = [...highTier].sort((a, b) => (b.priority - a.priority) || (a.o - b.o));
      const topPrioPool = highSortedByPrio.filter(c => c.priority >= 100).sort((a, b) => a.o - b.o);
      const midPrioPool = highSortedByPrio.filter(c => c.priority < 100).sort((a, b) => a.o - b.o);

      for (const pool of [topPrioPool, midPrioPool, lowTier]) {
        if (leagueSet.size >= targetRounds) break;
        const sampled = pickEvenly(pool, Math.min(needMid, pool.length));
        for (const c of sampled) tryAddMidweekCand(c, true);
        for (const c of pool) tryAddMidweekCand(c, true);
      }
      // 第2パス：月1節上限だけでは足りない場合のみ上限を解除して補充
      if (leagueSet.size < targetRounds) {
        for (const pool of [topPrioPool, midPrioPool, lowTier]) {
          for (const c of pool) tryAddMidweekCand(c, false);
        }
      }
      // 万一まだ足りなければ残りの有効日から近いものを追加（例：12/29等の空き日）
      if (leagueSet.size < targetRounds) {
        for (let o = bounds.openOffset + 3; o < bounds.closeOffset - 2 && leagueSet.size < targetRounds; o++) {
          if (!blockedSet.has(o) && !leagueSet.has(o) && !euroDaySet.has(o) && isRestGapOk(o, leagueGapOccupied, 3)) {
            const dow = dayDates[o].getDay();
            if ([2, 3, 0, 6].includes(dow)) {
              leagueSet.add(o);
              occupied.add(o);
              leagueGapOccupied.add(o);
            }
          }
        }
      }
      if (leagueSet.size < targetRounds) {
        for (let o = bounds.openOffset + 3; o < bounds.closeOffset - 2 && leagueSet.size < targetRounds; o++) {
          if (!blockedSet.has(o) && !leagueSet.has(o) && !euroDaySet.has(o) && isRestGapOk(o, leagueGapOccupied, 3)) {
            leagueSet.add(o);
            occupied.add(o);
            leagueGapOccupied.add(o);
          }
        }
      }
    }

    const matchdayOffsets = Array.from(leagueSet).sort((a, b) => a - b);

    // 8. 国内カップ早期ラウンド（R1: D3+D4, R2: +D2, R3: 3回戦）の配置
    const cupDaySet = new Set();
    const playerOccupied = new Set(leagueSet);
    for (const s of wctSlots) { playerOccupied.add(s.dayIndex); cupDaySet.add(s.dayIndex); }
    for (const s of lcupSlots) { playerOccupied.add(s.dayIndex); cupDaySet.add(s.dayIndex); }
    for (const s of ncupSlots) { playerOccupied.add(s.dayIndex); cupDaySet.add(s.dayIndex); }
    if (playerHasEuro) {
      for (const s of euroSlots) playerOccupied.add(s.dayIndex);
    }

    const lcupR32Off = lcupSlots[0] ? lcupSlots[0].dayIndex : dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 9, 23));
    const ncupR32Off = ncupSlots[0] ? ncupSlots[0].dayIndex : dayOffsetFromJuly1(seasonYear + 1, makeLocalDate(seasonYear + 1, 1, 4));
    const wctLastOff = wctSlots.length > 0 ? wctSlots[wctSlots.length - 1].dayIndex : (bounds.openOffset - 3);

    const earlyCupDefs = hasLeagueCup ? [
      { compType: 'leagueCup', code: 'L-CUP', roundKey: 'R1', label: 'L-CUP 1回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 8, 12)), minOff: Math.max(wctLastOff + 3, bounds.openOffset - 4), maxOff: lcupR32Off - 10, dows: [2, 3, 4], joinedDivs: ['d3', 'd4'] },
      { compType: 'leagueCup', code: 'L-CUP', roundKey: 'R2', label: 'L-CUP 2回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 8, 26)), minOff: Math.max(wctLastOff + 3, bounds.openOffset + 3), maxOff: lcupR32Off - 6, dows: [2, 3, 4], joinedDivs: ['d2', 'd3', 'd4'] },
      { compType: 'leagueCup', code: 'L-CUP', roundKey: 'R3', label: 'L-CUP 3回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 9, 10)), minOff: bounds.openOffset + 10, maxOff: lcupR32Off - 3, dows: [2, 3, 4], joinedDivs: ['d2', 'd3', 'd4'] },
      { compType: 'nationalCup', code: domesticCupCode, roundKey: 'R1', label: `${domesticCupCode} 1回戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 11, 4)), minOff: sepSat + 7, maxOff: ncupR32Off - 10, dows: [6, 3, 2, 4, 0], joinedDivs: ['d3', 'd4'] },
      { compType: 'nationalCup', code: domesticCupCode, roundKey: 'R2', label: `${domesticCupCode} 2回戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 11, 25)), minOff: octSat + 7, maxOff: ncupR32Off - 6, dows: [6, 3, 2, 4, 0], joinedDivs: ['d2', 'd3', 'd4'] },
      { compType: 'nationalCup', code: domesticCupCode, roundKey: 'R3', label: `${domesticCupCode} 3回戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 16)), minOff: novSat + 7, maxOff: ncupR32Off - 3, dows: [6, 3, 2, 4, 0], joinedDivs: ['d2', 'd3', 'd4'] }
    ] : [
      // 国内カップ1大会国（ESP/ITA/GER/FRA 64クラブ制）のR64（1回戦）は秋の空き週（10月下旬〜11月中旬）へ分散配置
      { compType: 'nationalCup', code: domesticCupCode, roundKey: 'R64', label: `${domesticCupCode} 1回戦`, targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, (countryCode === 'GER' || countryCode === 'FRA') ? 10 : 11, (countryCode === 'GER' || countryCode === 'FRA') ? 28 : 4)), minOff: sepSat + 7, maxOff: ncupR32Off - 21, dows: [3, 2, 4, 6], joinedDivs: ['d1', 'd2'] }
    ];

    const earlyCupSlots = [];
    const lastEarlyByComp = { leagueCup: -1, nationalCup: -1 };
    const earlyCupOccupiedWeeks = new Set();

    for (const ed of earlyCupDefs) {
      const playerParticipates = ed.joinedDivs.includes(playerDivOpt);
      const r32Limit = ed.compType === 'leagueCup' ? lcupR32Off : ncupR32Off;
      const minBound = Math.max(ed.minOff, lastEarlyByComp[ed.compType] + 3);
      const maxBound = Math.min(r32Limit - 3, ed.maxOff);

      let bestOff = -1;
      let bestScore = 999999;

      if (playerParticipates) {
        // プレイヤー参戦ラウンド：playerOccupied との中2日制約を厳守（同一週重複も回避優先）
        for (let o = minBound; o <= maxBound; o++) {
          if (blockedSet.has(o)) continue;
          const dow = dayDates[o].getDay();
          if (!ed.dows.includes(dow)) continue;
          if (!isRestGapOk(o, playerOccupied, 3)) continue;
          const wIdx = getWeekIndex(seasonYear, o);
          if (earlyCupOccupiedWeeks.has(wIdx)) continue;
          const dowPenalty = (dow === 3 || dow === 6) ? 0 : (dow === 2 ? 2 : 5);
          const score = Math.abs(o - ed.targetOff) + dowPenalty;
          if (score < bestScore) {
            bestScore = score;
            bestOff = o;
          }
        }
        // 緩和探索（曜日・同週制限を緩和しつつ中2日制約とR32より前は厳守）
        if (bestOff === -1) {
          for (let o = Math.max(wctLastOff + 3, lastEarlyByComp[ed.compType] + 3); o <= r32Limit - 3; o++) {
            if (blockedSet.has(o)) continue;
            if (!isRestGapOk(o, playerOccupied, 3)) continue;
            const score = Math.abs(o - ed.targetOff);
            if (score < bestScore) {
              bestScore = score;
              bestOff = o;
            }
          }
        }
      }

      if (bestOff === -1) {
        // 不参加または極端な過密時の裏日程フォールバック（R32より前・他カップと重複しない日）
        const fallbackStart = Math.max(lastEarlyByComp[ed.compType] + 3, ed.minOff);
        const fbPool = playerParticipates ? playerOccupied : cupDaySet;
        for (let o = fallbackStart; o <= r32Limit - 3; o++) {
          if (!blockedSet.has(o) && !leagueSet.has(o) && !cupDaySet.has(o) && !euroDaySet.has(o) && isRestGapOk(o, fbPool, 3) && [2, 3, 4, 6].includes(dayDates[o].getDay())) {
            const score = Math.abs(o - ed.targetOff);
            if (score < bestScore) {
              bestScore = score;
              bestOff = o;
            }
          }
        }
        if (bestOff === -1) {
          for (let o = fallbackStart; o <= r32Limit - 3; o++) {
            if (!blockedSet.has(o) && !cupDaySet.has(o) && !euroDaySet.has(o) && isRestGapOk(o, fbPool, 3)) {
              const score = Math.abs(o - ed.targetOff);
              if (score < bestScore) {
                bestScore = score;
                bestOff = o;
              }
            }
          }
        }
        if (bestOff === -1) {
          // プレイヤー参戦ラウンドの場合は最終フォールバックでも playerOccupied との中2日(3日)間隔を厳守する
          const searchPool = playerParticipates ? playerOccupied : cupDaySet;
          for (let o = fallbackStart; o <= r32Limit - 3; o++) {
            if (!blockedSet.has(o) && !euroDaySet.has(o) && isRestGapOk(o, searchPool, 3)) {
              bestOff = o;
              break;
            }
          }
          if (bestOff === -1) {
            // R32直前までに空きがなければ R32 以降も含め playerOccupied との中2日制約を満たす最短日へ退避
            for (let o = fallbackStart; o < bounds.closeOffset - 3; o++) {
              if (!blockedSet.has(o) && !euroDaySet.has(o) && isRestGapOk(o, searchPool, 3)) {
                bestOff = o;
                break;
              }
            }
          }
          if (bestOff === -1) {
            bestOff = Math.max(lastEarlyByComp[ed.compType] + 3, Math.min(r32Limit - 3, ed.targetOff));
          }
        }
      }

      if (bestOff !== -1) {
        lastEarlyByComp[ed.compType] = bestOff;
        cupDaySet.add(bestOff);
        if (playerParticipates) {
          playerOccupied.add(bestOff);
          earlyCupOccupiedWeeks.add(getWeekIndex(seasonYear, bestOff));
        }
        earlyCupSlots.push({
          dayIndex: bestOff,
          compType: ed.compType,
          roundKey: ed.roundKey,
          label: ed.label,
          code: ed.code,
          isEarlyRound: true,
          playerParticipates
        });
      }
    }

    // 9. 3部・4部限定カップ戦（EFT: フットボール・トロフィー, 48クラブ・6ラウンド）の配置
    const eftJoin = hasEft && (playerDivOpt === 'd3' || playerDivOpt === 'd4');
    const eftDefs = [
      { roundKey: 'R1', label: 'EFT 1回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 8, 28)), minOff: bounds.openOffset + 5, maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 9, 25)) },
      { roundKey: 'R32', label: 'EFT 2回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 10, 9)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 9, 26)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 11, 5)) },
      { roundKey: 'R16', label: 'EFT 3回戦', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 5)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 11, 15)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear, 12, 22)) },
      { roundKey: 'QF', label: 'EFT 準々決勝', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 22)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 1, 8)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 10)) },
      { roundKey: 'SF', label: 'EFT 準決勝', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 26)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 2, 12)), maxOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 3, 25)) },
      { roundKey: 'FINAL', label: 'EFT 決勝', targetOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 4, 8)), minOff: dayOffsetFromJuly1(seasonYear, makeLocalDate(seasonYear + 1, 3, 26)), maxOff: bounds.closeOffset - 8 }
    ];
    const eftSlots = [];
    let lastEftOff = -1;
    for (const ed of (hasEft ? eftDefs : [])) {
      const minBound = Math.max(ed.minOff, lastEftOff + 3);
      const maxBound = Math.min(bounds.closeOffset - 6, ed.maxOff);
      let bestOff = -1;
      let bestScore = 999999;
      if (eftJoin) {
        for (let o = minBound; o <= maxBound; o++) {
          if (blockedSet.has(o) || cupDaySet.has(o)) continue;
          const dow = dayDates[o].getDay();
          if (![2, 3, 4, 6].includes(dow)) continue;
          if (!isRestGapOk(o, playerOccupied, 3)) continue;
          const dowPenalty = (dow === 2 || dow === 3) ? 0 : (dow === 4 ? 1 : 4);
          const score = Math.abs(o - ed.targetOff) + dowPenalty;
          if (score < bestScore) { bestScore = score; bestOff = o; }
        }
        if (bestOff === -1) {
          for (let o = Math.max(wctLastOff + 3, lastEftOff + 3); o <= bounds.closeOffset - 6; o++) {
            if (blockedSet.has(o) || cupDaySet.has(o)) continue;
            if (!isRestGapOk(o, playerOccupied, 3)) continue;
            const score = Math.abs(o - ed.targetOff);
            if (score < bestScore) { bestScore = score; bestOff = o; }
          }
        }
      }
      if (bestOff === -1) {
        const fbStart = Math.max(lastEftOff + 3, minBound);
        for (let o = fbStart; o <= bounds.closeOffset - 6; o++) {
          if (!blockedSet.has(o) && !leagueSet.has(o) && !cupDaySet.has(o) && !euroDaySet.has(o)) {
            const score = Math.abs(o - ed.targetOff);
            if (score < bestScore) { bestScore = score; bestOff = o; }
          }
        }
        if (bestOff === -1) {
          bestOff = Math.max(lastEftOff + 3, Math.min(bounds.closeOffset - 6, ed.targetOff));
        }
      }
      if (bestOff !== -1) {
        lastEftOff = bestOff;
        cupDaySet.add(bestOff);
        if (eftJoin) {
          playerOccupied.add(bestOff);
        }
        eftSlots.push({
          dayIndex: bestOff,
          compType: 'leagueTrophy',
          roundKey: ed.roundKey,
          label: ed.label,
          code: 'EFT',
          isEftCup: true,
          playerParticipates: eftJoin
        });
      }
    }

    // 結合したカップ・欧州戦スロット一覧（R32〜FINALの既存契約を維持）
    const cupSlots = [...wctSlots, ...euroSlots, ...lcupSlots, ...ncupSlots].sort((a, b) => a.dayIndex - b.dayIndex);

    return {
      version: CALENDAR_RULES_VERSION,
      countryCode,
      hasLeagueCup,
      hasWinterBreak,
      hasEft,
      domesticCupCode,
      seasonYear,
      totalDays,
      totalRounds: targetRounds,
      playerEuroCompKey,
      playerEuroCode,
      bounds,
      intlWindows,
      tournaments,
      intlBreakSet,
      summerTournamentSet,
      winterTournamentSet,
      winterBreakSet,
      boxingOff,
      newYearOff,
      matchdayOffsets,
      cupSlots,
      earlyCupSlots,
      eftSlots,
      backgroundEuroLeagueSlots
    };
  }

  const exported = {
    CALENDAR_RULES_VERSION,
    makeLocalDate,
    diffDays,
    firstWeekdayOnOrAfter,
    lastWeekdayOnOrBefore,
    nthWeekdayOfMonth,
    dayOffsetFromJuly1,
    getSeasonTotalDays,
    getInternationalTournamentsForCalendarYear,
    getSeasonTournaments,
    getIntlWindows,
    getLeagueSeasonBounds,
    isRestGapOk,
    planSeasonSlots
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (root) {
    for (const k of Object.keys(exported)) {
      root[k] = exported[k];
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
