(() => {
  'use strict';
  const $=id=>document.getElementById(id), T=DuckTournament, A=DuckArt, S=DuckSeasons, C=DuckChaosEngine, C2=DuckChaosEngineV2, C3=DuckChaosEngineV23, C3v22=DuckChaosEngineV22, C3v21=DuckChaosEngineV21, C3v20=DuckChaosEngineV20, C3v19=DuckChaosEngineV19, C3v18=DuckChaosEngineV18, C3v17=DuckChaosEngineV17, C3v16=DuckChaosEngineV16, C3v15=DuckChaosEngineV15, C3v14=DuckChaosEngineV14, C3v13=DuckChaosEngineV13, C3v12=DuckChaosEngineV12, C3v11=DuckChaosEngineV11, C3v10=DuckChaosEngineV10, C3old=DuckChaosEngineV3, C3v4=DuckChaosEngineV4, C3v5=DuckChaosEngineV5, C3v6=DuckChaosEngineV6, C3v7=DuckChaosEngineV7, C3v8=DuckChaosEngineV8, C3v9=DuckChaosEngineV9, SOUND_KEY='vit-dua-sound';
  // Saved races replay with the engine version they were started on. New races run chaos-v4 (C3: it keeps every chaos-v3 skill).
  const ENGINES={[C.version]:C,[C2.version]:C2,[C3old.version]:C3old,[C3v4.version]:C3v4,[C3v5.version]:C3v5,[C3v6.version]:C3v6,[C3v7.version]:C3v7,[C3v8.version]:C3v8,[C3v9.version]:C3v9,[C3v10.version]:C3v10,[C3v11.version]:C3v11,[C3v12.version]:C3v12,[C3v13.version]:C3v13,[C3v14.version]:C3v14,[C3v15.version]:C3v15,[C3v16.version]:C3v16,[C3v17.version]:C3v17,[C3v18.version]:C3v18,[C3v19.version]:C3v19,[C3v20.version]:C3v20,[C3v21.version]:C3v21,[C3v22.version]:C3v22,[C3.version]:C3}, engineFor=version=>Object.hasOwn(ENGINES,version)?ENGINES[version]:null;
  // Every page of a room must run the same code. BUILD matches the ?v= on index.html's scripts and styles (a test keeps
  // them equal), so a fresh index.html skips every cached file. The host's build rides in each snapshot: a player page on
  // an older one reloads once to fetch the new files.
  const DODGE_KEYS=['up','down','left','right'],ARROW_KEY={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
  const MAX_KEYS=60; // keys a duck may press in a race (the engine's own cap): the host keeps the first 60 it gets
  const BUILD='20261223-01',newerBuild=b=>typeof b==='string'&&b>BUILD;let buildWarned=false;
  let bannerUntil=0; // race-clock time the twist banner hides; pausing freezes it
  // Slow motion: each twist plays SLOWMO_WINDOW race-seconds over slowmoMs() of real time.
  // Only the display clock slows; the simulated result never changes.
  // slowmoUntil is on the race clock, so pausing keeps the remaining slow motion.
  // Default ("fast effects"): the camera snaps in, a hit freezes for HIT_STOP_MS, and the twist plays
  // over 1.2 s before the camera pulls back out. "Slow effects" (opt-in, for Teams screen sharing that
  // drops frames) stretches it to 3 s with no zoom, shake or hit-stop and a lighter effects canvas.
  const SLOWMO_WINDOW=.27, SLOW_FX_KEY='vit-dua-slow-fx', HIT_STOP_MS=110;
  // Slow effects by default (screen sharing lags); only an explicit '0' keeps fast effects.
  let slowFx=(()=>{try{return localStorage.getItem(SLOW_FX_KEY)!=='0';}catch{return true;}})(), hitStop=0;
  // Slow effects (screen sharing): each twist's slow motion is sized from how many twists the race has, between SLOW_MIN
  // and SLOW_MAX ms, so all the slow motion adds at most half the race length (a 40 s race lasts about a minute).
  const SLOW_MIN=1800, SLOW_MAX=3200;let slowMs=SLOW_MAX;
  const slowmoMs=()=>slowFx?slowMs:1200, slowmoRate=()=>SLOWMO_WINDOW*1000/slowmoMs();
  function planSlowmo(){const cast=!!current?.active?.lineup?.casts;let n=0,last=-Infinity;for(const e of race?.events||[])if((e.type==='hazard'||e.type==='skill'&&!cast)&&e.scheduled&&e.time-last>=SLOWMO_WINDOW){n++;last=e.time;}
    if(cast)n+=race.racers.filter(r=>!C3.passive.includes(r.skill.id)).length; // a race with casts sizes it from every skill to come, so it never changes mid-race
    slowMs=Math.round(Math.max(SLOW_MIN,Math.min(SLOW_MAX,((race?.duration||40)*.5/Math.max(1,n)+SLOWMO_WINDOW)*1000)));document.documentElement.style.setProperty('--fx-time',`${slowmoMs()/1000}s`);}
  // New days race at least this long so every twist has room to play out (older days keep their length).
  const MIN_RACE_SECONDS=50,DEFAULT_RACE_SECONDS=65;let slowmoUntil=0;
  // Photo finish: when the runner-up ends within PHOTO_GAP of the line, the last
  // PHOTO_WINDOW race-seconds play at PHOTO_RATE with the camera on the finish line.
  const PHOTO_GAP=.015, PHOTO_WINDOW=1.2, PHOTO_RATE=.3;let photoFinish=false, photoActive=false;
  const KEY='vit-dua-seasons-v3', LEGACY_KEY='vit-dua-club-v2', ROOM_KEY='vit-dua-room';
  // ?phong=CODE&ten=NAME: this page is a player in someone else's race room (it never touches the saved tournament).
  const roomQuery=new URLSearchParams(location.search),viewerCode=(roomQuery.get('phong')||'').toUpperCase(),viewerName=roomQuery.get('ten')||'';
  const viewer=!!(viewerName&&window.DuckRoom?.validCode(viewerCode));
  let hereSent=null,dealtShown=null,room=null,roomCode=null,roomStartAt=0,publishTimer=null,meId=null,viewerRaceId=null,latestState=null,skillsAfterRoom=false;
  // With a room open, each turn to pick lasts PICK_SECONDS; then the host picks a random duck for that player.
  const PICK_SECONDS=10;let pickTurn=null,pickDeadline=0,pickTimer=null;
  // With a room open, each player casts their own skill (race seconds of wind-up let the cast reach every page first).
  const CAST_WINDUP=1,CAST_WAIT=3;let castSentAt=0,castAim=null,targetsKey='';
  let store={version:3,currentId:null,currentSeasonId:null,seasons:[],sessions:[]}, current=null, selected=null, setupMode='season', starArmed=false;
  let race=null, phase='idle', raf=null, lastTime=0, lastSaved=0, nodes=[], runwayWidth=0;
  // Long river: the camera (world px) and the sizes it frames with, all from measure(); display only.
  let camX=0, camAt=0, camShown='', viewW=0, worldW=0, runwayLeft=0, duckHalf=0, measurePending=false, sceneryKey='';
  let mapDots=[], dotShown=[], shownP=[], mapW=0, viewShown=''; // the strip map: a dot per duck, its last transform, each duck's shown progress
  let audio=null, sound=soundPref(), lastTick=-1, sprintAnnounced=false, leadersKey='', toastTimer;
  let dialogAction=()=>{}, storageBlocked=false;
  let eventCursor=0, runeMarkerKey='', skillNodes=[], obstacleNodes=new Map(), obstacleMeets=null, quizAnswer=null, quizMeets=null, pendingDodges=[], pendingRiddles=[], specialsKey='', hostLineup=null, obstacleSfxAt=0;
  let visuals=null, racerViews=[], owners=[], currentSample=[], checkpoint=null, runeSpawns=[], lastTimerText='', lastSprintState=false;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const node=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e;};
  const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const dateLabel=value=>value.split('-').reverse().join('/');
  const clock=seconds=>{const n=Math.max(0,Math.ceil(seconds));return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;};
  const uuid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-');
  const money=n=>`${new Intl.NumberFormat('vi-VN').format(n)}đ`;
  const seasonDays=season=>store.sessions.filter(e=>e.seasonId===season.id).map(e=>e.session);
  const currentSeason=()=>store.seasons.find(s=>s.id===current?.seasonId)||null;
  const openSeason=()=>store.seasons.find(s=>!s.closedAt)||null;
  const seasonView=()=>store.seasons.find(s=>s.id===store.currentSeasonId)||currentSeason();
  const queue=()=>T.selectionState(current.session,current.type,current.picks);
  const isLegacy=()=>current?.session.version===2;
  const starsOf=()=>current?.stars||[];
  // Everyone has a duck: the last in the queue got the one left (dealt, they had no choice), else null.
  const lastDealt=()=>current&&!current.active&&current.stage==='picking'&&Object.keys(current.picks).length===participants().length?queue().order.at(-1):null;
  // ⭐×2 when the star doubled the round (×4 on double points: the kì ngộ is a secret at the picks, so a star bets blind),
  // ⭐ when it was played without doubling.
  const starDoubled=(entry,record)=>entry.points!==T.roundPoints(record.entries.length,entry.rank,false,current.session.version,record.twist||null,{place:record.place??null,jar:record.jar??null,gift:entry.gift??null,price:record.price??null,...T.shareFor(record,entry.duckId)});
  const starTimes=record=>record.twist==='points2'?'×4':'×2';
  const starMark=(entry,record)=>entry.star?(starDoubled(entry,record)?` ⭐${starTimes(record)}`:' ⭐'):'';
  // A box buyer's sum, so the price and the box show: chaos-v17 (the round has a price) "(rank −price ±box)×2", chaos-v16
  // "rank×2 −1 ±box" (its star never doubled a box).
  const giftMath=(entry,record)=>{
    if(!entry.gift)return '';const v=current.session.version,n=record.entries.length,x={place:record.place??null,jar:record.jar??null},price=record.price??1;
    const base=T.roundPoints(n,entry.rank,false,v,record.twist,x),box=T.roundPoints(n,entry.rank,false,v,record.twist,{...x,gift:entry.gift,price:record.price??null})-base+price;
    const tail=`−${price}${box?` ${box>0?'+':'−'}${Math.abs(box)}`:''}`,twice=starDoubled(entry,record);
    return ` = ${record.price?(twice?`(${base} ${tail})×2`:`${base} ${tail}`):`${twice?`${base}×2`:base} ${tail}`}`;
  };
  // chaos-v18: Ông Tơ's group average "= ⌈(5+2)/2⌉", a side or hero bonus "= 4 +2"; ×2 when the star doubled the round.
  const shareMath=(entry,record)=>{
    const x=T.shareFor(record,entry.duckId),n=record.entries.length,twice=starDoubled(entry,record),base=n-entry.rank+1;
    // chaos-v23: Ăn khế "= 6 +3" (3 gang), "= 7×3" or "= 0, rơi xuống biển" (12 gang); Chọi trâu's kèo "= 4 −3".
    if(record.twist==='khe'){const sum=!x.bag?`${base} +3`:entry.rank<=Math.floor(n/2)?`${base}×3`:'0, rơi xuống biển';return ` = ${twice?`(${sum})×2`:sum}`;}
    const sum=x.mates?`⌈(${x.mates.map(r=>n-r+1).join('+')})/${x.mates.length}⌉`:x.bonus?`${base} ${x.bonus>0?'+':'−'}${Math.abs(x.bonus)}`:'';
    return sum?` = ${twice?(x.mates?`${sum}×2`:`(${sum})×2`):sum}`:'';
  };
  const amountFor=id=>outcome().contributions?.find(c=>c.playerId===id)?.amount||0;
  const contributionLabel=id=>isLegacy()?(outcome().coffeeIds.includes(id)?'☕ Bao cà phê':'—'):(amountFor(id)?money(amountFor(id)):'—');
  const playerName=id=>current.session.players.find(p=>p.id===id)?.name||'—';
  const outcome=()=>T.coffeeStatus(current.session);
  function participants(envelope=current){
    if(envelope.type!=='tie')return envelope.session.players;
    const status=T.coffeeStatus(envelope.session);
    const ids=status.status==='tie'?status.tiedIds:(envelope.session.tiebreaks.at(-1)?.entries.map(e=>e.playerId)||[]);
    return envelope.session.players.filter(p=>ids.includes(p.id));
  }
  function toast(message,ms=4000){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;},ms);}
  function warning(message){$('storage-warning').textContent=message;$('storage-warning').hidden=false;}
  function writeSaved(json){if(viewer)return;try{localStorage.setItem(KEY,json);}catch{warning('Không thể lưu tiến trình vào trình duyệt. Hãy giữ trang mở và tải bảng điểm CSV sau khi chơi.');}}
  function save(){checkpoint=null;publishRoom();if(storageBlocked||viewer)return;writeSaved(JSON.stringify(store));}
  function saveCheckpoint(){
    if(storageBlocked)return;
    const active=current?.active;if(!active){save();return;}
    if(!checkpoint||checkpoint.current!==current||checkpoint.active!==active){
      // Serialize immutable season/history only once per race. Keys and values
      // are encoded independently: player text can never collide with a marker.
      const sessionIndex=store.sessions.indexOf(current),fields=Object.entries(current),activeIndex=fields.findIndex(([key])=>key==='active');
      if(sessionIndex<0||activeIndex<0){save();return;}
      const field=([key,value])=>`${JSON.stringify(key)}:${JSON.stringify(value)}`;
      const rootFields=Object.entries(store).filter(([key])=>key!=='sessions').map(field);
      const beforeSessions=store.sessions.slice(0,sessionIndex).map(s=>JSON.stringify(s));
      const afterSessions=store.sessions.slice(sessionIndex+1).map(s=>JSON.stringify(s));
      const beforeFields=fields.slice(0,activeIndex).map(field),afterFields=fields.slice(activeIndex+1).map(field);
      checkpoint={current,active,
        prefix:`{${rootFields.join(',')},"sessions":[${beforeSessions.length?beforeSessions.join(',')+',':''}{${beforeFields.length?beforeFields.join(',')+',':''}"active":`,
        suffix:`${afterFields.length?','+afterFields.join(','):''}}${afterSessions.length?','+afterSessions.join(','):''}]}`};
    }
    writeSaved(checkpoint.prefix+JSON.stringify(active)+checkpoint.suffix);
  }
  // chaos-v3 lineup: one skill and one trait per duck, dealt before the picks and shown on the duck cards.
  const duckNo=(t,count)=>Number.isInteger(t)&&t>=0&&t<count;
  // Skills and traits are checked against the deck of the race's own engine: chaos-v10 dropped the speed camera, and a
  // host on an older build still races chaos-v9 (a page that checked against its newest deck would drop that race's every input).
  const deckOf=version=>{const E=engineFor(version);return E?.skills&&E.traits?E:C3;};
  const lineupOk=(l,count,E=C3)=>!!l&&typeof l==='object'&&['skills','traits'].every(k=>Array.isArray(l[k])&&l[k].length===count)&&l.skills.every(id=>E.skills.some(s=>s.id===id))&&l.traits.every(id=>E.traits.some(t=>t.id===id))
    &&(l.luck===undefined||Array.isArray(l.luck)&&l.luck.length===count&&l.luck.every(v=>Number.isInteger(v)&&v>=0&&v<=3))&&(l.rule===undefined||knownRule(l.rule))
    &&(l.casts===undefined||Array.isArray(l.casts)&&l.casts.length===count&&l.casts.every(t=>t===null||Number.isFinite(t)&&t>=0))
    &&(l.targets===undefined||Array.isArray(l.targets)&&l.targets.length===count&&l.targets.every(t=>t===null||duckNo(t,count)||Array.isArray(t)&&t.length>0&&t.every(x=>duckNo(x,count))&&new Set(t).size===t.length))
    &&(l.pilots===undefined||Array.isArray(l.pilots)&&l.pilots.length===count&&l.pilots.every(p=>typeof p==='boolean'))&&(l.fast===undefined||Array.isArray(l.fast)&&l.fast.length<=count&&l.fast.every(x=>duckNo(x,count))&&new Set(l.fast).size===l.fast.length)&&(l.plays===undefined||Array.isArray(l.plays)&&l.plays.length===count)&&(l.gifts===undefined||Array.isArray(l.gifts)&&l.gifts.length===count&&l.gifts.every(g=>typeof g==='boolean'))
    &&(l.duels===undefined||Array.isArray(l.duels)&&l.duels.length===count&&l.duels.every((t,d)=>t===null||duckNo(t,count)&&t!==d)&&new Set(l.duels.flatMap((t,d)=>t===null?[]:[d,t])).size===2*l.duels.filter(t=>t!==null).length)
    &&(l.dodges===undefined||Array.isArray(l.dodges)&&l.dodges.length===count&&l.dodges.every(d=>d===null||Array.isArray(d)&&d.length<=MAX_KEYS&&d.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&p[0]>=0&&DODGE_KEYS.includes(p[1]))));
  const plainLineup=l=>({skills:[...l.skills],traits:[...l.traits],...(l.luck?{luck:[...l.luck]}:{}),...(l.rule?{rule:l.rule}:{}),...(l.casts?{casts:[...l.casts]}:{}),...(l.targets?{targets:l.targets.map(t=>Array.isArray(t)?[...t]:t)}:{}),...(l.pilots?{pilots:[...l.pilots]}:{}),...(l.dodges?{dodges:l.dodges.map(d=>d&&d.map(p=>[...p]))}:{}),...(l.answers?{answers:l.answers.map(x=>x&&[...x])}:{}),...(l.riddles?{riddles:l.riddles.map(x=>x&&x.map(a=>[...a]))}:{}),...(l.plays?{plays:l.plays.map(x=>x&&x.map(a=>[...a]))}:{}),...(l.fast?{fast:[...l.fast]}:{}),...(l.gifts?{gifts:[...l.gifts]}:{}),...(l.duels?{duels:[...l.duels]}:{})});
  // Special rule: a new one each round (days made before rules existed have none).
  // chaos-v12: the kì ngộ (C3.dayRules) replaces the day rules; the older ones still rebuild races already played.
  const RULE_BOOK=[...C3.dayRules,...C3v11.dayRules,...C3v11.retiredDayRules];
  const dayRuleOf=id=>RULE_BOOK.find(r=>r.id===id);
  const knownRule=id=>!!dayRuleOf(id);
  const isKiNgo=id=>C3.dayRules.some(r=>r.id===id);
  // Each race draws its own kì ngộ, never one already had this cycle while a fresh one is left: a cycle runs across the
  // season's days (history: every race's rule, day by day) until every kì ngộ that can come has come, then the first
  // repeat starts the next one, still never the one just played. A big one about one race in two (the reverse at most
  // once a day: session.rounds keep each round's twist), and never on a tiebreak.
  // The score-swinging kì ngộ come in SCORE_SHARE of the regular rounds (user, 2026-12-21: they must come more often; it was
  // about 19%). Each family runs its own cycle. The other rounds split big/mild by BIG_SHARE, which keeps their old ratio.
  const SCORE_KI_NGO=['gift','jar','points2','lucky','thief','khe','buffalo'],isScore=id=>SCORE_KI_NGO.includes(id),SCORE_SHARE=.4;
  const BIG_SHARE=.4,roll=()=>crypto.getRandomValues(new Uint32Array(1))[0]/2**32;
  // ?kingo=<id> on the host's page holds one kì ngộ for every race (to show a rule off, and for tests); a big one still
  // skips tiebreaks.
  const FORCED_KI_NGO=roomQuery.get('kingo');
  // Double points and the jar (chaos-v16) never come in the day's last round: every star still unused is spent there, and
  // each would multiply (chaos-v23 Ăn khế too: túi 12 gang ×3). A market (gift, chaos-v23 khế and chọi trâu) needs
  // players' pages, so it never comes while no room is open.
  const NOT_LAST=['points2','jar','khe'],MARKET_KI_NGO=['gift','khe','buffalo'];
  // Retired from the draw and the rule book (the engine keeps them, so races already played still replay): Thạch Sanh,
  // too hard to follow (user, 2026-12-18).
  const RETIRED_KI_NGO=['ogre'],liveKiNgo=C3.dayRules.filter(r=>!RETIRED_KI_NGO.includes(r.id));
  const ruleHistory=seasonId=>(seasonId?store.sessions.filter(e=>e.seasonId===seasonId).sort((a,b)=>a.session.date.localeCompare(b.session.date)):[current].filter(Boolean)).flatMap(e=>(e.raceReplays||[]).map(r=>r.lineup?.rule)).filter(Boolean);
  const cycleOf=history=>history.reduce((seen,id)=>seen.has(id)?new Set([id]):seen.add(id),new Set());
  // At most MAX_MILD regular rounds a day get a mild kì ngộ (user, 2026-12-22); after that every regular round draws a big
  // one. Tiebreaks (mild only) don't count.
  const MAX_MILD=3,isMild=id=>liveKiNgo.some(r=>r.id===id&&!r.big);
  const mildRounds=day=>{const regular=new Set((day?.session?.rounds||[]).map(r=>r.id));return(day?.raceReplays||[]).filter(r=>regular.has(r.id)&&isMild(r.lineup?.rule)).length;};
  const drawDayRule=(previous=null,session=null,tie=false,history=[],mild=0)=>{const last=!tie&&!!session&&session.rounds.length===session.roundLimit-1,capped=!tie&&mild>=MAX_MILD;
    if(isKiNgo(FORCED_KI_NGO)&&!(tie&&dayRuleOf(FORCED_KI_NGO).big)&&!(last&&NOT_LAST.includes(FORCED_KI_NGO)))return FORCED_KI_NGO;
    const reversed=!!session?.rounds?.some(r=>r.twist==='reverse'),big=!tie&&(capped||roll()<BIG_SHARE),sized=list=>list.filter(r=>!!r.big===big);previous??=history.at(-1)??null;
    const fits=liveKiNgo.filter(r=>r.id!==previous&&!(r.id==='reverse'&&reversed)&&!(NOT_LAST.includes(r.id)&&last)&&!(MARKET_KI_NGO.includes(r.id)&&!room)&&!(capped&&!r.big));
    // a score round draws from the score family (none fits: from the rest); each family keeps its own cycle
    const score=!tie&&roll()<SCORE_SHARE&&fits.some(r=>isScore(r.id)),pool=fits.filter(r=>isScore(r.id)===score);
    const played=cycleOf(history.filter(id=>isScore(id)===score)),fresh=pool.filter(r=>!played.has(r.id));
    // score: fresh, then a repeat. The rest: fresh of the size rolled, then any fresh (a tiebreak: mild only), then a repeat;
    // an engine with no big rules: any
    const from=(score?[fresh,pool]:[sized(fresh),...(tie?[]:[fresh]),sized(pool),pool]).find(list=>list.length);return from[Math.floor(roll()*from.length)].id;};
  // A round's twist for the tournament: the kì ngộ that changes its points (regular rounds only).
  const TWIST_IDS=['reverse','points2','lucky','thief','jar','gift','thread','sides','ogre','khe','buffalo'],twistOf=(a,type)=>{const id=type==='regular'?a?.lineup?.rule:null;return TWIST_IDS.includes(id)?id:null;};
  // What the day records for a finished race (host and players alike): with a chaos-v16 twist, its hidden value from the
  // race (the red or the thief's place, the jar factor) and each buyer's box, by player.
  function roundInput(a,type){
    const twist=twistOf(a,type),owner=duck=>Object.keys(current.picks).find(p=>current.picks[p]===duck);
    const gifts=twist==='gift'&&race.gifts?Object.fromEntries(race.gifts.flatMap((box,duck)=>box?[[owner(duck),box]]:[])):null;
    return {id:a.id,picks:{...current.picks},order:race.results.map(r=>r.id),completedAt:new Date().toISOString(),...(type==='regular'?{stars:starsOf()}:{}),...(twist?{twist}:{}),
      ...(twist==='lucky'?{place:race.luckyPlace}:twist==='thief'?{place:race.thiefPlace}:{}),...(twist==='jar'?{jar:race.jarFactor}:{}),...(gifts?{gifts}:{}),...(twist==='gift'&&giftPriceOf(a.engine)!==1?{price:giftPriceOf(a.engine)}:{}),
      ...(twist==='thread'?{groups:race.groups}:twist==='sides'?{water:race.water}:twist==='ogre'?{hero:race.hero}:{}),
      // chaos-v23: the market's choices, by duck: túi 12 gang, and each kèo [challenger, challenged]
      ...(twist==='khe'?{bags:(a.lineup.gifts||[]).flatMap((on,d)=>on?[d]:[])}:twist==='buffalo'?{bouts:(a.lineup.duels||[]).flatMap((t,d)=>t===null?[]:[[d,t]])}:{})};
  }
  // Comeback luck for the players trailing the day's standings (regular rounds only), per duck they picked.
  const luckOf=()=>current&&current.type==='regular'&&!isLegacy()?T.luckLevels(current.session):{};
  // Luck works for the whole trailing half, but only the player(s) dead last get the visible clover.
  const lastPlaceIds=()=>{if(!current||current.type!=='regular'||isLegacy()||!current.session.rounds.length)return new Set();const table=T.standings(current.session),worst=Math.max(...table.map(r=>r.rank));return new Set(table.filter(r=>r.rank===worst).map(r=>r.playerId));};
  const luckByDuck=()=>{const levels=luckOf(),out=participants().map(()=>0);for(const [id,duck] of Object.entries(current.picks))out[duck]=levels[id]||0;return out;};
  const skillOf=id=>C3.skills.find(s=>s.id===id)||C3v9.skills.find(s=>s.id===id), traitOf=id=>C3.traits.find(t=>t.id===id)||C3v20.traits.find(t=>t.id===id);
  // Skill table: built from the engine's own lists, so it can never drift from the game.
  const TIER_NOTE={S:'Đảo cục diện',A:'Đòn mạnh',B:'Ổn định',C:'Nhẹ, hên xui'};
  const tierBadge=t=>{const b=node('span',`tier tier-${t}`,t);b.title=`Hạng ${t}: ${TIER_NOTE[t]}`;return b;};
  function ruleList(items){const dl=node('dl','skill-rule-list');for(const it of items){const d=node('div');d.append(node('dt','',`${it.icon} ${it.name}`),node('dd','',it.description));dl.append(d);}return dl;}
  function showSkills(){
    const f=document.createDocumentFragment();
    f.append(node('p','muted','Hạng cho biết hiệu ứng mạnh cỡ nào với chủ vịt. Hạng S chỉ thắng nhỉnh hơn hạng C khoảng 15–20%, nên vịt hạng nào cũng có cửa.'));
    for(const t of ['S','A','B','C']){const list=C3.skills.filter(s=>s.tier===t),h=node('h3');h.append(tierBadge(t),` Hạng ${t} · ${TIER_NOTE[t]} · ${list.length} skill`);f.append(h,ruleList(list));}
    f.append(node('h3','',C3.tuning?.passive?`${C3.traits.length} nội tại · Mỗi vịt một cái, nổ tối đa 1 lần mỗi trận`:`${C3.traits.length} đặc tính · Mỗi vịt một cái, tác dụng cả trận`),ruleList(C3.traits));
    f.append(node('h3','',`Bản đồ · Mỗi trận bốc một trong ${C3.maps.length} map`),ruleList(C3.maps));
    f.append(node('h3','','Kì ngộ · Mỗi vòng một vị thần ban một luật mới (luật lớn ⚡ hiếm hơn, không ra ở lượt phụ)'),ruleList(liveKiNgo.map(r=>({...r,name:`${r.name} · ${mascotOf(r.id).name}${r.big?' ⚡':''}`}))));
    $('skills-content').replaceChildren(f);open('skills-dialog');
  }
  function ensureLineup(){
    if(viewer||!current||current.active||current.stage!=='picking'||isLegacy())return;
    // A lineup dealt before chaos-v14 has no fast lanes: deal again for cá chép while nobody has picked yet.
    if(!lineupOk(current.lineup,participants().length)||current.rule==='carp'&&!current.lineup.fast&&!Object.keys(current.picks).length){current.lineup=plainLineup(C3.deal(participants().length));save();}
  }
  function validateEnvelope(raw){
    if(!raw||!['regular','tie'].includes(raw.type)||!['picking','result','complete'].includes(raw.stage))throw Error('Trạng thái giải không hợp lệ.');
    const clean={seasonId:raw.seasonId??null,session:T.validateSession(raw.session),type:raw.type,stage:raw.stage,picks:{},active:null,raceReplays:[]};
    const players=participants(clean), ids=new Set(players.map(p=>p.id)), chosen=new Set();
    if(!raw.picks||typeof raw.picks!=='object'||Array.isArray(raw.picks))throw Error('Lựa chọn đã lưu không hợp lệ.');
    for(const [id,duck] of Object.entries(raw.picks)){if(!ids.has(id)||!Number.isInteger(duck)||duck<0||duck>=players.length||chosen.has(duck))throw Error('Lựa chọn đã lưu không hợp lệ.');clean.picks[id]=duck;chosen.add(duck);}
    const stars=raw.stars===undefined?[]:raw.stars;
    if(!Array.isArray(stars)||new Set(stars).size!==stars.length||stars.some(id=>typeof id!=='string'||!Object.hasOwn(clean.picks,id)||!T.starAvailable(clean.session,id))||(stars.length&&(clean.type!=='regular'||clean.stage!=='picking')))throw Error('Ngôi sao hy vọng đã lưu không hợp lệ.');
    if(stars.length)clean.stars=[...stars]; // ponytail: absent means none, so old saves keep their exact shape
    if(raw.rule!==undefined){if(!knownRule(raw.rule)||clean.session.version===2)throw Error('Luật của ngày không hợp lệ.');clean.rule=isKiNgo(raw.rule)?raw.rule:drawDayRule(null,clean.session);} // a day made before the kì ngộ draws one
    if(clean.stage==='picking'&&lineupOk(raw.lineup,players.length))clean.lineup=plainLineup(raw.lineup); // invalid or missing: dealt again
    if(raw.active){const a=raw.active;T.validatePicks(players,clean.picks);if(clean.stage!=='picking'||!Number.isInteger(a.seed)||a.seed<0||a.seed>4294967295||typeof a.id!=='string'||!a.id||a.id.length>128||!Number.isFinite(a.elapsed)||a.elapsed<0||a.elapsed>clean.session.duration||!Number.isFinite(a.countdownLeft)||a.countdownLeft<0||a.countdownLeft>LONGEST_START)throw Error('Lượt đang đua không hợp lệ.');if(clean.type==='regular'&&clean.session.rounds.length>=clean.session.roundLimit)throw Error('Lượt đã hoàn tất.');if(clean.type==='tie'&&T.coffeeStatus(clean.session).status!=='tie')throw Error('Lượt phụ không hợp lệ.');if([...clean.session.rounds,...clean.session.tiebreaks].some(r=>r.id===a.id))throw Error('Lượt bị trùng.');clean.active={id:a.id,seed:a.seed,elapsed:a.elapsed,countdownLeft:a.countdownLeft};}
    if(raw.active?.engine!==undefined){if(!engineFor(raw.active.engine))throw Error('Phiên bản cuộc đua chưa được hỗ trợ.');clean.active.engine=raw.active.engine;}
    if(raw.active?.lineup!==undefined){if(!lineupOk(raw.active.lineup,players.length,deckOf(raw.active.engine)))throw Error('Đội hình skill của lượt đang đua không hợp lệ.');clean.active.lineup=plainLineup(raw.active.lineup);}
    const recordSizes=new Map([...clean.session.rounds,...clean.session.tiebreaks].map(r=>[r.id,r.entries.length])),records=new Set(recordSizes.keys());
    if(Array.isArray(raw.raceReplays)){const seen=new Set();for(const r of raw.raceReplays){if(r&&records.has(r.id)&&!seen.has(r.id)&&engineFor(r.engine)&&Number.isInteger(r.seed)&&r.seed>=0&&r.seed<=4294967295&&(r.lineup===undefined||lineupOk(r.lineup,recordSizes.get(r.id),deckOf(r.engine)))){clean.raceReplays.push({id:r.id,seed:r.seed,engine:r.engine,...(r.lineup?{lineup:plainLineup(r.lineup)}:{})});seen.add(r.id);}}}
    if(clean.stage==='picking')T.selectionState(clean.session,clean.type,clean.picks);
    return clean;
  }
  function load(){
    try{
      const raw=localStorage.getItem(KEY), legacy=raw?null:localStorage.getItem(LEGACY_KEY);if(!raw&&!legacy)return;
      const saved=JSON.parse(raw||legacy);
      if(!Array.isArray(saved.sessions)||(raw?saved.version!==3||!Array.isArray(saved.seasons):saved.version!==2))throw Error('Định dạng lưu không hợp lệ.');
      const sessions=saved.sessions.map(e=>validateEnvelope(raw?e:{...e,seasonId:null}));
      if(new Set(sessions.map(e=>e.session.id)).size!==sessions.length)throw Error('Trùng ngày đua.');
      const seasons=raw?saved.seasons.map(s=>S.validateSeason(s,sessions.filter(e=>e.seasonId===s.id).map(e=>e.session))):[];
      if(new Set(seasons.map(s=>s.id)).size!==seasons.length||seasons.filter(s=>!s.closedAt).length>1)throw Error('Danh sách mùa giải không hợp lệ.');
      for(const e of sessions){if(e.session.version!==2&&!seasons.some(s=>s.id===e.seasonId))throw Error('Ngày đua thiếu mùa giải.');if(e.session.version===2&&e.seasonId!==null)throw Error('Không gán tiền hồi tố cho dữ liệu cũ.');}
      store={version:3,currentId:saved.currentId,currentSeasonId:raw?saved.currentSeasonId:null,seasons,sessions};
      current=sessions.find(e=>e.session.id===store.currentId)||sessions.at(-1)||null;if(current){store.currentId=current.session.id;store.currentSeasonId=current.seasonId;}
      if(legacy)save();
    }catch{storageBlocked=true;warning('Không đọc được dữ liệu đã lưu. Bản cũ được giữ nguyên; phiên này không ghi đè dữ liệu. Bạn vẫn có thể tạo mùa để chơi thử và tải CSV.');}
  }
  function close(id){if($(id).open)$(id).close();}
  function open(id){if(!$(id).open){$(id).showModal();armPickTimer();}}
  function setSlowFx(){$('slow-fx').setAttribute('aria-pressed',String(slowFx));$('slow-fx').querySelector('span').textContent=slowFx?'🐢 Hiệu ứng chậm':'⚡ Hiệu ứng nhanh';$('slow-fx').title=slowFx?'Đang chiếu chậm từng pha 3 giây, không zoom (hợp khi share Teams bị giật). Bấm để về hiệu ứng nhanh.':'Đang zoom nhanh, khựng hình, chiếu chậm 1,2 giây mỗi pha. Bấm để chiếu chậm 3 giây không zoom (hợp khi share Teams bị giật).';document.documentElement.style.setProperty('--fx-time',`${slowmoMs()/1000}s`);}
  function setSound(){const span=$('sound').querySelector('span');span.textContent=sound?'Âm thanh bật':'Âm thanh tắt';$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Tắt âm thanh':'Bật âm thanh');}
  function activateAudio(){if(!sound)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}catch{sound=false;setSound();toast('Trình duyệt chưa hỗ trợ âm thanh.');}}
  function tone(f,d=.12,delay=0){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.10,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+d+.02);o.onended=()=>{o.disconnect();g.disconnect();};}
  function stop(){if(raf!==null)cancelAnimationFrame(raf);raf=null;}
  function schedule(){raf=requestAnimationFrame(frame);}
  function clearRace(){stop();cancelSfx();visuals?.destroy();visuals=null;race=null;camX=0;showCamera();clearMap();phase='idle';eventCursor=0;runeMarkerKey='';obstacleNodes.clear();pendingDodges=[];pendingRiddles=[];quizAnswer=null;gameCtl=null;specialsKey='';$('river').classList.remove('upside');document.querySelectorAll('.toll-gate').forEach(e=>e.remove());finaleKey='';document.querySelectorAll('.finale-rock').forEach(e=>e.remove());['quiz-card','quiz-board','camera-pill'].forEach(id=>{const n=$(id);if(n){n.hidden=true;delete n.dataset.key;}});hostLineup=null;document.querySelectorAll('.obstacle-marker').forEach(e=>e.remove());skillNodes=[];if($('dodge-pad'))$('dodge-pad').hidden=true;racerViews=[];currentSample=[];checkpoint=null;lastTimerText='';lastSprintState=false;$('river').classList.remove('is-running');$('race-overlay').hidden=true;$('timer').classList.remove('sprint');$('skill-reveal').replaceChildren();$('event-history').replaceChildren();$('event-feed').replaceChildren();}

  function render(){
    if(!current)return;
    const s=current.session, players=participants(), active=!!current.active, picking=current.stage==='picking'&&!active&&!currentSeason()?.closedAt, status=outcome();
    document.body.classList.toggle('race-active',active);
    const round=Math.min(s.rounds.length+(current.stage==='picking'?1:0),s.roundLimit)||1;
    $('session-heading').textContent=`${isLegacy()?'Lịch sử cũ':'Ngày đua'} · ${dateLabel(s.date)}`;
    $('session-meta').textContent=`${s.players.length} người · ${s.duration} giây/vòng · ${s.roundLimit} vòng · ${isLegacy()?'Giữ luật cà phê cũ, không tính quỹ':'Chót 60.000đ · Kế chót 40.000đ'}`;
    $('round-caption').textContent=current.type==='tie'?'LƯỢT PHÂN ĐỊNH':'LƯỢT ĐUA';
    $('round-number').replaceChildren(node('span','',current.type==='tie'?'⚖':String(round).padStart(2,'0')),node('small','',current.type==='tie'?' không cộng điểm':` / ${s.roundLimit}`));
    $('round-progress').replaceChildren(...Array.from({length:s.roundLimit},(_,i)=>{const b=node('button',i<s.rounds.length?'done':i===s.rounds.length?'current':'',i<s.rounds.length?`✓ ${i+1}`:String(i+1));b.disabled=i>=s.rounds.length||active;b.setAttribute('aria-label',`Lượt ${i+1}${i<s.rounds.length?' — xem kết quả':''}`);b.onclick=()=>showRound(s.rounds[i],'regular',false);return b;}));
    const chosen=Object.keys(current.picks).length, order=T.selectionOrder(s,current.type), orderedPlayers=order.map(id=>players.find(p=>p.id===id)).filter(Boolean);
    selected=picking?queue().nextPlayerId:null;
    $('pick-count').textContent=`${chosen}/${players.length} đã chọn`;
    $('pick-help').textContent=s.rounds.length?'Chót vòng trước chọn trước → về nhất chọn cuối.':'Vòng đầu ngày: chọn lần lượt theo danh sách.';
    $('players').replaceChildren(...orderedPlayers.map((p,index)=>{
      const duck=current.picks[p.id], b=node('button',`player${p.id===selected&&picking?' selected':''}${duck!==undefined?' chosen':''}`);b.dataset.playerId=p.id;b.disabled=!picking||p.id!==selected;b.setAttribute('aria-pressed',String(p.id===selected));
      const luck=lastPlaceIds().has(p.id)?luckOf()[p.id]||0:0;
      const info=node('span','player-info');info.append(node('span','player-name',`${index+1}. ${p.name}${starsOf().includes(p.id)?' ⭐':''}${luck?` ${'🍀'.repeat(luck)}`:''}`),node('span','player-duck',duck===undefined?(p.id===selected?'Đến lượt chọn vịt':`Chờ lượt chọn ${index+1}`):`#${duck+1} · ${A.name(duck)}${p.id===lastDealt()?' · vịt còn lại':''}`));if(s.version>=4&&!T.starAvailable(s,p.id))info.append(node('span','star-used','☆ đã dùng sao'));b.append(node('span','avatar',p.name.split(/\s+/).map(n=>Array.from(n)[0]).slice(-2).join('')),info,node('span','player-check',duck===undefined?(p.id===selected?'→':'…'):'✓'));b.onclick=()=>{if(!current.active&&current.stage==='picking'&&p.id===queue().nextPlayerId)focusDuck();};return b;
    }));
    $('selected-player').textContent=players.find(p=>p.id===selected)?.name||(chosen===players.length?'Cả hội đã chọn xong':'—');
    $('selection-hint').textContent=picking&&selected?`Lượt chọn ${chosen+1}/${players.length}`:'Đội hình đã chốt';
    // The last player's duck was dealt: their star stays open for them until the start (switched on the record itself).
    const dealt=current.type==='regular'?lastDealt():null,starFor=selected||dealt;
    const starOpen=picking&&!!starFor&&(!viewer||starFor===meId)&&current.type==='regular'&&T.starAvailable(s,starFor);if(!starOpen||dealt)starArmed=false;
    const starForced=starOpen&&T.starForced(s,starFor);if(starForced&&!dealt)starArmed=true;
    const starOn=dealt?starsOf().includes(dealt):starArmed,who=dealt&&!viewer?playerName(dealt):'';
    $('star-toggle').hidden=!starOpen;$('star-toggle').disabled=starForced;$('star-toggle').setAttribute('aria-pressed',String(starOn));
    $('star-toggle').textContent=starForced?'⭐ Vòng cuối: bắt buộc dùng sao':who?(starOn?`⭐ Sao đang bật cho ${who}`:`☆ ${who} dùng sao lượt này`):starOn?'⭐ Sao đang bật cho lượt này':'☆ Dùng sao lượt này';
    ensureLineup();
    $('duck-grid').replaceChildren(...players.map((_,id)=>{
      const owner=players.find(p=>current.picks[p.id]===id);
      const b=node('button',`duck-card${owner?' claimed':''}${viewer&&owner?.id===meId?' mine':''}`);b.dataset.duckId=String(id);b.disabled=!picking||!!owner||!selected||(viewer&&selected!==meId);b.setAttribute('aria-label',`${A.name(id)} số ${id+1}${owner?` — ${owner.name} đã chọn`:' — còn trống'}`);b.setAttribute('aria-pressed',String(!!owner));
      const art=node('span');art.innerHTML=A.svg(id);b.append(node('span','duck-number',`#${String(id+1).padStart(2,'0')}`),art,node('strong','',A.name(id)),node('small','',owner?`${owner.name} ✓`:'Chọn vịt này'));
      const sk=!isLegacy()&&current.lineup&&skillOf(current.lineup.skills[id]),tr=sk&&traitOf(current.lineup.traits[id]);
      if(sk){const tag=node('small','skill-tag',`${sk.icon} ${sk.name} `);tag.append(tierBadge(sk.tier));b.append(tag,node('small','skill-detail',sk.description));if(tr)b.append(node('small','talent-tag',`${tr.icon} ${tr.name}`),node('small','talent-detail',tr.description));b.setAttribute('aria-label',`${b.getAttribute('aria-label')} · Skill ${sk.name} hạng ${sk.tier}: ${sk.description}${tr?` · ${C3.tuning?.passive&&C3.traits.includes(tr)?'Nội tại':'Đặc tính'} ${tr.name}: ${tr.description}`:''}`);}
      b.onclick=()=>pick(id);return b;
    }));
    $('random-picks').disabled=!picking||chosen===players.length;
    $('undo-last-pick').disabled=!picking||chosen===0;
    $('new-game').disabled=active||!!openSeason();$('new-game').title=openSeason()?'Chốt mùa hiện tại trước khi tạo mùa mới.':'';$('saved-games').disabled=active;
    $('start').hidden=!picking;$('start').disabled=chosen!==players.length;
    $('start').textContent=current.type==='tie'?'Xuất phát đua phụ ↗':`Xuất phát lượt ${s.rounds.length+1} ↗`;
    $('pause').hidden=!active;$('pause').disabled=phase==='countdown';$('pause').textContent=phase==='paused'?'▶ Tiếp tục':'Ⅱ Tạm dừng';
    $('next').hidden=current.stage==='picking';$('next').textContent=nextLabel();
    $('selection').hidden=active;$('track').hidden=!active;
    if(!active){$('timer').textContent=clock(s.duration);$('arena-label').textContent=current.type==='tie'?'ĐUA PHỤ · KHÔNG CỘNG ĐIỂM':'CHỌN THEO THỨ TỰ ƯU TIÊN';$('arena-title').textContent=current.stage==='complete'?'Ngày đua đã chốt!':picking?(current.type==='tie'?'Một lượt quyết định!':'Đội hình đang chờ!'):'Đã chốt kết quả lượt này';$('race-status').textContent=picking?(chosen===players.length?'Đủ đội hình. Cả hội sẵn sàng chưa?':`Đến lượt ${playerName(selected)} chọn vịt.`):'Điểm đã được cộng và lưu. Xem kết quả hoặc tiếp tục.';}
    renderStandings();renderHistory();renderSeason();if(viewer)renderViewer();else armPickTimer();showPickClock();
    $('coffee-banner').hidden=status.status==='pending';
    if(status.status==='resolved'){$('coffee-names').textContent=status.coffeeIds.map(id=>`${playerName(id)}${isLegacy()?'':` · ${money(amountFor(id))}`}`).join('  &  ');$('coffee-description').textContent=isLegacy()?'Kết quả luật cà phê cũ — không tính khoản đóng quỹ.':'Đã ghi nhận 100.000đ phải đóng vào quỹ mùa. Vào Quỹ mùa giải để đánh dấu khoản đã thu.';$('final-summary').textContent='Xem tổng kết ngày ↗';}
    else if(status.status==='tie'){$('coffee-names').textContent='Đồng điểm! Thêm một lượt phân định.';$('coffee-description').textContent=`${status.tiedIds.map(playerName).join(', ')} đua phụ để phân định vị trí cuối${isLegacy()?'':' và khoản 60k / 40k'}. Tổng điểm giữ nguyên.`;$('final-summary').textContent='Chọn vịt đua phụ →';}
    $('final-summary').disabled=active;
  }
  function renderStandings(){
    const table=T.standings(current.session), status=outcome();
    $('standings').replaceChildren(...table.map(row=>{const e=node('div',`standing${status.coffeeIds.includes(row.playerId)?' coffee':''}`);e.append(node('span','standing-position',status.coffeeIds.includes(row.playerId)?'🪙':`#${row.rank}`),node('span','standing-name',row.name),node('strong','standing-total',row.total),node('small','', 'điểm'));return e;}));
    $('scored-rounds').textContent=`${current.session.rounds.length} lượt`;$('first-points').textContent=current.session.players.length;$('export').disabled=current.session.rounds.length===0;
  }
  function renderHistory(){
    const regular=current.session.rounds.map(r=>({r,type:'regular'})), ties=current.session.tiebreaks.map(r=>({r,type:'tie'}));
    const records=[...regular,...ties];
    $('round-history').replaceChildren(...(records.length?records.map(({r,type})=>{const b=node('button','history-card'),winner=topOf(r);b.disabled=!!current.active;b.append(node('span','',type==='tie'?'⚖ LƯỢT PHÂN ĐỊNH':`VÒNG ${String(r.number).padStart(2,'0')}`),node('strong','',`🥇 ${playerName(winner.playerId)}`),node('small','',`${A.name(winner.duckId)}${type==='regular'?` · ${signed(winner.points)} điểm`:' · Không cộng điểm'}`));b.onclick=()=>showRound(r,type,false);return b;}):[node('p','empty','Chưa có vòng đua nào. Cả hội sẵn sàng chưa?')]));
  }
  function focusDuck(id){const target=id===undefined?null:$('duck-grid').querySelector(`[data-duck-id="${id}"]:not(:disabled)`);(target||$('duck-grid').querySelector('button:not(:disabled)'))?.focus({preventScroll:true});}
  // own: the player picked on their own device, so they steer their duck through the obstacles.
  function pick(duck,own=false){if(viewer){viewerPick(duck);return;}if(!current||current.active||current.stage!=='picking'||currentSeason()?.closedAt)return;const players=participants(),nextId=queue().nextPlayerId;if(!nextId||!Number.isInteger(duck)||duck<0||duck>=players.length||Object.values(current.picks).includes(duck))return;current.picks[nextId]=duck;current.pilots=[...(current.pilots||[]).filter(p=>p!==nextId),...(own?[nextId]:[])];if((starArmed||T.starForced(current.session,nextId))&&current.type==='regular'&&T.starAvailable(current.session,nextId))current.stars=[...starsOf(),nextId];starArmed=false;dealLast();save();render();if(Object.keys(current.picks).length===players.length)$('start').focus({preventScroll:true});else focusDuck();}
  // The last player has no choice left: the last duck is theirs at once. Their star stays open until the start. Each player's
  // page says it is there when a pick round opens (kind 'here', current.here), so a dealt player counts as steering it.
  function dealLast(){
    const left=queue().order.filter(id=>current.picks[id]===undefined);if(left.length!==1)return;
    const id=left[0],taken=new Set(Object.values(current.picks));current.picks[id]=participants().findIndex((_,i)=>!taken.has(i));
    if((current.here||[]).includes(id))current.pilots=[...(current.pilots||[]).filter(p=>p!==id),id]; // their page said they are here
    if(current.type==='regular'&&T.starForced(current.session,id)&&T.starAvailable(current.session,id))current.stars=[...starsOf(),id];
  }
  // The dealt player's star, switched on or off until the start (the host's button, or their own page's request).
  function setStar(id,on){
    if(viewer||lastDealt()!==id||current.type!=='regular'||!T.starAvailable(current.session,id)||T.starForced(current.session,id))return;
    current.stars=[...starsOf().filter(x=>x!==id),...(on?[id]:[])];save();render();
  }
  function viewerPick(duck){if(!room||!current||current.active||current.stage!=='picking')return;if(!meId||queue().nextPlayerId!==meId){toast('Chưa tới lượt bạn chọn.');return;}if(Object.values(current.picks).includes(duck))return;const star=starArmed;starArmed=false;Promise.resolve(room.send({player:meId,duck,star,build:BUILD})).then(()=>toast('Đã gửi lựa chọn, chờ máy chủ phòng xác nhận…',2500)).catch(e=>toast(e.message));}
  function undoPick(){if(viewer||!current||current.active||current.stage!=='picking'||currentSeason()?.closedAt)return;const done=queue().order.filter(id=>current.picks[id]!==undefined);if(!done.length)return;const undo=done.length===participants().length&&done.length>1?done.slice(-2):done.slice(-1),duck=current.picks[undo[0]]; // the last duck was dealt: it goes back with the pick before it
    for(const id of undo)delete current.picks[id];current.pilots=(current.pilots||[]).filter(id=>!undo.includes(id));current.stars=starsOf().filter(id=>!undo.includes(id));starArmed=false;save();render();focusDuck(duck);}
  function randomPicks(){
    if(viewer||!current||current.active||current.stage!=='picking')return;
    const players=participants(), pool=players.map((_,i)=>i).filter(i=>!Object.values(current.picks).includes(i));if(!pool.length)return;
    let x;const cap=4294967296-(4294967296%pool.length);do{x=crypto.getRandomValues(new Uint32Array(1))[0];}while(x>=cap);pick(pool[x%pool.length]);
  }
  function makeTrack(){
    photoActive=false;document.querySelector('.race-water').classList.remove('photo-finish');document.querySelector('.race-water').classList.toggle('windy',race.rule?.id==='wind');document.querySelector('.race-water').classList.remove('cuoi-fog','water-rising','mountain-rising');cuoiSlot=-1;camX=0;showCamera();ogreEl=race.ogreAt?node('span','ogre','👹'):null;if(ogreEl)ogreEl.title='Chằn tinh';endSlowmo();planSlowmo();glides={};gains=[];hitStop=0;cancelSfx();
    bombHolder=-1;bombTickAt=0;bombEnds=(race.events||[]).filter(e=>e.outcome==='armed'&&e.fuse).map(e=>e.time+e.fuse);const players=participants();nodes=[];eventCursor=0;passiveQueue=[];passiveBadges=[];hideBanner();photoFinish=closeFinish(race);if($('commentary'))$('commentary').hidden=true;runeMarkerKey='';finaleKey='';skillNodes=[];obstacleNodes.clear();Object.assign(narration,{until:0,rank:0,pending:null});racerViews=[];currentSample=[];lastTimerText='';lastSprintState=false;
    owners=race.racers.map(r=>players.find(p=>current.picks[p.id]===r.id)?.name||A.name(r.id));
    runeSpawns=(race.events||[]).filter(e=>e.type==='rune-spawn');
    $('lanes').replaceChildren(...race.racers.map(r=>{
      const lane=node('div',race.fast?.includes(r.id)?'lane fast-lane':'lane'),runway=node('div','runway'),racer=node('div','racer'),art=node('span','duck-body');art.innerHTML=A.svg(r.id);
      racer.style.setProperty('--duck-color',A.colors[r.id%A.colors.length]);racer.style.setProperty('--bob-delay',`${-(r.id*.31).toFixed(2)}s`);
      const rankBadge=node('span','racer-rank'),stateBadge=node('span','racer-state'),emote=node('span','racer-emote');
      racer.append(node('span','wake'),art,node('span','racer-label',owners[r.id]),rankBadge,emote,node('span','racer-bomb','💣'));
      const ownerId=players.find(p=>current.picks[p.id]===r.id)?.id;if(ownerId&&starsOf().includes(ownerId)){racer.classList.add('has-star');racer.append(node('span','racer-star','⭐'));racer.title=`⭐ ${racer.title}`;}
      racer.title=`${A.name(r.id)} — ${owners[r.id]}`;
      if(r.skill){const badge=node('span','racer-skill',r.skill.icon);badge.title=`${r.skill.name}: ${r.skill.description}`;racer.append(badge,stateBadge);racer.title+=`${r.talent?` · ${r.talent.name}`:''} · ${r.skill.name}${r.trait?` · ${r.trait.icon} ${r.trait.name}`:''}`;}
      // chaos-v21: a passive badge, ringed while armed, greyed once spent (no-skill rounds: the skill passives start spent).
      if(r.trait&&passiveRace()){const dead=race.rule?.id==='noskill'&&NEEDS_SKILL.has(r.trait.id),t=node('span',`racer-passive ${dead?'used':'armed'}`,r.trait.icon);t.title=`${r.trait.name}: ${r.trait.description}`;passiveBadges[r.id]=t;racer.append(t);}
      else if(r.trait){const t=node('span','racer-trait',r.trait.icon);t.title=`${r.trait.name}: ${r.trait.description}`;racer.append(t);}
      // chaos-v18: Ông Tơ's red thread (one colour per group), Sơn Tinh – Thủy Tinh's side.
      if(race.groups){const g=race.groups.findIndex(x=>x.includes(r.id)),t=node('span','racer-tie','🧶');racer.style.setProperty('--tie',TIE_COLORS[g%TIE_COLORS.length]);t.title=`Se duyên với ${race.groups[g].filter(d=>d!==r.id).map(d=>owners[d]).join(', ')}`;racer.classList.add('tied');racer.append(t);}
      if(race.water){const thuy=race.water.includes(r.id),t=node('span','racer-side',thuy?'🌊':'⛰️'),side=thuy?'side-thuy':'side-son';t.title=thuy?'Phe Thủy Tinh':'Phe Sơn Tinh';racer.classList.add(side);lane.classList.add(side);racer.querySelector('.racer-label').textContent=`${thuy?'🌊':'⛰️'} ${owners[r.id]}`;racer.append(t);} // the side on the name tag and lane all race (user: 'k biết phe nào')
      if(r.luck&&lastPlaceIds().has(ownerId)){const l=node('span','racer-luck','🍀'.repeat(r.luck));l.title=`Bùa may cấp ${r.luck}: đang ở cuối bảng điểm nên vịt nhanh hơn ${r.luck*2}%, dễ thoát nạn và dễ được giúp hơn.`;racer.append(l);}
      runway.append(racer);lane.append(node('span','lane-number',String(r.id+1).padStart(2,'0')),runway);nodes.push(racer);
      racerViews[r.id]={element:racer,stateBadge,rankBadge,emote,face:'',flags:-1,rank:0};return lane;
    }));
    markDucks();
    const chaotic=!!race.events;
    document.querySelector('.skill-reveal-wrap').hidden=!chaotic;
    document.querySelector('.event-history-panel').hidden=!chaotic;
    $('event-feed').hidden=!chaotic;
    $('event-history').replaceChildren();$('event-feed').replaceChildren();
    $('skill-reveal').replaceChildren(...(chaotic?race.racers.map(r=>{const owner=players.find(p=>current.picks[p.id]===r.id),chip=node('div','skill-chip');chip.dataset.duckId=String(r.id);chip.dataset.skillId=r.skill.id;chip.title=r.talent?`${r.skill.description} · Thiên phú: ${r.talent.description}`:r.skill.description;chip.append(node('strong','skill-owner',`${owner?.name||A.name(r.id)} · #${r.id+1}`),node('span','skill-name',`${r.skill.icon} ${r.skill.name}`));skillNodes[r.id]=chip;return chip;}):[]));
    castAim=null;targetsKey='';const casting=!!current.active?.lineup?.casts;$('skill-mode').textContent=`Mỗi vịt một skill · ${!casting?'Tự kích hoạt':viewer?'Chủ vịt tự bấm tung':'Chủ vịt tự bấm · bấm ô để tung hộ'}`;
    if(!viewer&&casting)skillNodes.forEach((chip,id)=>{chip.tabIndex=0;chip.setAttribute('role','button');chip.title=`Bấm để tung skill hộ ${owners[id]}`;chip.onclick=()=>{if(!castFor(id))toast('Chưa tung được skill này lúc này.');};});
    buildMap();visuals?.destroy();showWeather();visuals=window.DuckRaceVisuals?.create({lite:slowFx,container:document.querySelector('.race-water'),river:$('river'),nodes,reduced:()=>reduced.matches,seed:race.seed,weather:race.weather?.id,duration:race.duration,bend:bendAt,map:race.map||null,camera:()=>camX})||null;
    if(viewer&&meId&&current.picks[meId]!==undefined){racerViews[current.picks[meId]]?.element.classList.add('mine');mapDots[current.picks[meId]]?.classList.add('mine');}
    // A player's river is cut to fit above their control bar: it opens on their own lane.
    const river=$('river'),lane=viewer&&meId?nodes[current.picks[meId]]?.closest('.lane'):null;river.scrollTop=0;
    if(lane)river.scrollTop=Math.max(0,lane.getBoundingClientRect().top-river.getBoundingClientRect().top-(river.clientHeight-lane.offsetHeight)/2);
    measure();
  }
  function eventText(event,picks=current.picks){
    const owner=id=>{const entry=Object.entries(picks).find(([,duck])=>duck===id);return entry?playerName(entry[0]):A.name(id);};
    const who=Number.isInteger(event.actorId)?owner(event.actorId):'Đường đua';
    const target=Number.isInteger(event.targetId)&&event.targetId!==event.actorId?` → ${owner(event.targetId)}`:'';
    return `${event.icon||'✦'} ${who}${target}: ${event.label}`;
  }
  function eventItem(event,picks){const item=node('li','race-event',`${event.time.toFixed(1)}s · ${eventText(event,picks)}`);item.dataset.eventId=String(event.id);item.dataset.eventTime=String(event.time);return item;}
  // Twist banner: newest twist in big type; simultaneous twists are counted.
  // Colours: red harms, green self-buffs, purple tricks (swaps, traps, lullabies), blue guards.
  const TWIST_TONE={blocked:'guard',reflected:'guard',immune:'guard',swapped:'swap',dropped:'swap',asleep:'swap',fly:'boost',boost:'boost',jackpot:'boost',mistake:'boost',pull:'boost',ghost:'boost',roll:'boost',giant:'boost',eat:'boost',awake:'boost',ride:'boost',teleport:'swap',startled:'swap',none:'swap',won:'boost',shield:'guard',points:'boost'}, TONE_HZ={harm:220,boost:880,swap:660,guard:520};
  function twistTone(event){if(event.type==='passive')return event.outcome==='drop'?'harm':event.outcome==='none'?'swap':event.passive==='carapace'||event.passive==='payback'?'guard':'boost';return TWIST_TONE[event.outcome]||(event.outcome==='fallback'&&event.skill!=='mirror'?'boost':'harm');}
  // chaos-v3 skill tier (S/A/B/C) of an event; a copycat plays at the tier of what it copied. Older races have none.
  const tierOf=e=>e.type==='skill'&&race?.racers[0]?.skill?.tier?skillOf(e.copied||e.skill)?.tier||null:null;
  function showBanner(list,quiet){
    const event=list.at(-1),kind=twistTone(event),banner=$('twist-banner'),icon=event.icon||'✦',full=eventText(event);
    // Mirror/buoy reactions ride on the attack that triggered them, so only scheduled twists count.
    const phases=list.filter(e=>e.scheduled).length;
    const tier=['S','A'].find(t=>list.some(e=>e.scheduled&&tierOf(e)===t)),star=list.find(e=>e.scheduled&&tierOf(e)==='S');
    // ✨ SIÊU CẤP: a rare golden version, picked from the race seed and the event so every screen of a room agrees.
    const gold=!!window.DuckRaceVisuals?.golden?.(race.seed,event);
    const text=(gold?'✨ SIÊU CẤP · ':'')+(full.startsWith(`${icon} `)?full.slice(icon.length+1):full)+(phases>1?` · ${phases} pha liên tiếp!`:'');
    // Letters drop in one by one; CSS staggers them by --i.
    // Words never break; their letters drop in one by one (CSS staggers by --i).
    const letters=node('span','twist-text');let index=0;
    text.split(' ').forEach((word,w)=>{if(w)letters.append(' ');const span=node('span','twist-word');Array.from(word).forEach(ch=>{const l=node('span','twist-letter',ch);l.style.setProperty('--i',String(index++));span.append(l);});letters.append(span);});
    // Keep the banner off the ducks involved: twists in the top half show it low, and vice versa.
    const ids=list.flatMap(e=>[e.actorId,e.targetId,...(e.affectedIds||[])]).filter(Number.isInteger),high=ids.length&&ids.reduce((a,b)=>a+b,0)/ids.length<(nodes.length-1)/2;
    const intro=!!star&&sIntro(star);
    banner.replaceChildren(node('span','twist-icon',icon),letters);banner.className=`twist-banner ${event.finale?'finale':gold?'gold':kind}${high?' low':''}${intro?' after-intro':''}`;void banner.offsetWidth;banner.hidden=false;bannerUntil=event.time+1.2;
    if(!quiet)startSlowmo(list,kind,tier); // chaos-v21: a passive banner (quiet) only shows
    if(!playSfx(list,[...(intro?[['drop',event.time]]:[]),...(gold?[['sparkle',event.time+.3*SLOWMO_WINDOW]]:[])]))tone(TONE_HZ[kind],.12);
    const talk=list.findLast(e=>e.type==='skill')||event;narrate(list.every(e=>e.type==='gift')?giftTalk(list):window.DuckCommentary?.line(talk,id=>owners[id]||A.name(id)),talk.type==='skill'?3:2);
  }
  // S-tier intro: the river dims for a beat under a big skill-name card (CSS, real time, inside the slow motion it already has).
  function sIntro(event){
    const water=document.querySelector('.race-water'),skill=skillOf(event.copied||event.skill);water.querySelector('.s-intro')?.remove();if(!skill)return false;
    const card=node('div','s-intro');card.setAttribute('aria-hidden','true');card.append(node('span','s-intro-icon',skill.icon),node('strong','s-intro-name',skill.name.toUpperCase()));
    water.append(card);setTimeout(()=>card.remove(),900);return true;
  }
  // Commentator: a caption on the river, read aloud in Vietnamese when sound is on. say() talks at once (start, finish).
  function say(text){narration.pending=null;sayLine(text,0);}
  function sayLine(text,rank){const box=$('commentary');if(!box||!text)return;box.textContent=`🎙️ ${text}`;box.hidden=false;box.classList.remove('fresh');void box.offsetWidth;box.classList.add('fresh');speak(text);narration.until=performance.now()+(1+text.length*.065)*1000;narration.rank=rank;}
  // In the race lines take turns: one at a time, read to the end, then a short rest. Only the opening line (rank 0) may
  // be cut short. While one is read, the next waits (skills, rank 3, before river events and your own lane moments,
  // rank 2; a newer line of the same rank takes the place of the older) and goes stale after a few seconds.
  const narration={until:0,rank:0,pending:null},NARRATE={gap:1200,stale:2500,stuck:4000};
  // The browser's own 'speaking' flag can stick (Chrome): it only holds the next line for up to NARRATE.stuck ms past the estimate.
  const talking=()=>{const left=narration.until+NARRATE.gap-performance.now();return left>0||!!window.speechSynthesis?.speaking&&left>-NARRATE.stuck;};
  function narrate(text,rank){
    if(!text)return;
    if(!talking()||narration.rank===0){narration.pending=null;sayLine(text,rank);return;}
    if(!(narration.pending?.rank>rank))narration.pending={text,rank,at:performance.now()};
  }
  function flushNarration(){const p=narration.pending;if(!p||talking())return;narration.pending=null;if(performance.now()-p.at<=NARRATE.stale)sayLine(p.text,p.rank);}
  let voiceHinted=false;
  function speak(text){
    if(!sound||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
    // Without a Vietnamese voice the browser reads Vietnamese in an English one: captions only, and say why once.
    const voices=speechSynthesis.getVoices?.()||[],voice=voices.find(v=>/^vi/i.test(v.lang));
    if(!voice){if(voices.length&&!voiceHinted){voiceHinted=true;toast('Máy này chưa có giọng đọc tiếng Việt nên bình luận chỉ hiện chữ. Mở game bằng Microsoft Edge để nghe bình luận tiếng Việt.',9000);}return;}
    try{const u=new SpeechSynthesisUtterance(text);u.lang='vi-VN';u.voice=voice;u.rate=1.15;u.pitch=1.1;speechSynthesis.cancel();speechSynthesis.speak(u);}
    catch{} // ponytail: speech is a bonus; a browser without it still shows captions
  }
  // Slow effects (screen sharing) only zoom and shake for S/A-tier skills, gently: [zoom, zoom-in time, shake strength].
  const SOFT_CAMERA={S:[1.15,'.5s',.45],A:[1.08,'.5s',.3]};
  function startSlowmo(list,kind,tier){
    const water=document.querySelector('.race-water');
    nodes.forEach(n=>n.classList.remove('twist-focus'));
    for(const e of list)for(const id of [e.actorId,e.targetId,...(e.affectedIds||[])])if(Number.isInteger(id))nodes[id]?.classList.add('twist-focus');
    water.classList.add('slowmo');water.classList.remove('shake','flash');void water.offsetWidth;water.classList.add('flash');
    // Camera: zoom toward the centre of the ducks involved (river and effects canvas share the origin).
    const focus=nodes.filter(n=>n.classList.contains('twist-focus')),box=water.getBoundingClientRect(),soft=slowFx&&SOFT_CAMERA[tier];
    // Slow effects: full zoom and shake repaint the whole frame and stutter on Teams, so only a soft one for big skills.
    const ids=[...new Set(list.flatMap(e=>[e.actorId,e.targetId,...(e.affectedIds||[])]))].filter(id=>Number.isInteger(id)&&Number.isFinite(shownP[id]));
    // Off screen = none of its ducks in view (not their mean): then ping the strip; else zoom on the ducks in view.
    const on=new Set(ids.filter(id=>{const x=worldX(shownP[id]);return x>=camX&&x<=camX+viewW;})),away=viewW>0&&ids.length>0&&!on.size;
    const aim=viewW>0&&on.size?focus.filter(n=>on.has(nodes.indexOf(n))):focus;
    if(away){water.classList.remove('zoom');pingMap(ids.reduce((s,id)=>s+worldX(shownP[id]),0)/ids.length);}
    else if(aim.length&&!reduced.matches&&(!slowFx||soft)){const c=aim.map(n=>n.getBoundingClientRect()).reduce((s,r)=>({x:s.x+(r.left+r.width/2-box.left)/aim.length,y:s.y+(r.top+r.height/2-box.top)/aim.length}),{x:0,y:0});
      water.style.setProperty('--zx',`${Math.round(c.x)}px`);water.style.setProperty('--zy',`${Math.round(c.y)}px`);water.style.setProperty('--zoom',soft?String(soft[0]):'1.45');water.style.setProperty('--zoom-in',soft?soft[1]:'.16s');water.classList.add('zoom');}
    const shake=!reduced.matches&&(soft?tier==='S'||kind==='harm':!slowFx&&(kind==='harm'||tier==='S'));
    if(shake){water.style.setProperty('--shake',soft?String(soft[2]):'1');void water.offsetWidth;water.classList.add('shake');if(!slowFx&&kind==='harm')hitStop=HIT_STOP_MS;} // reflow restarts the shake
    slowmoUntil=current.active.elapsed+SLOWMO_WINDOW;
  }
  function endSlowmo(){slowmoUntil=0;document.querySelector('.race-water')?.classList.remove('slowmo','shake','flash',...(photoActive?[]:['zoom']));$('twist-banner')?.classList.add('settled');nodes.forEach(n=>n.classList.remove('twist-focus'));if(measurePending)setTimeout(measure,500);} // after the .45s zoom-out
  function showWeather(){
    const water=document.querySelector('.race-water'),w=race?.weather;
    water.classList.remove('weather-sunny','weather-rain','weather-wind','weather-storm','weather-fog','weather-night','fog-lifted');
    if(w)water.classList.add(`weather-${w.id}`);$('weather-label').textContent=w?`${w.icon} ${w.name}`:'';
    const m=race?.map;water.classList.remove('map-jungle','map-rapids','map-lotus','map-canal','map-ice','winding');if(m){water.classList.add(`map-${m.id}`);if(m.bend?.amp)water.classList.add('winding');}
    $('map-name').textContent=m?`${m.icon} ${m.name.toUpperCase()}`:'VƯỜN NHIỆT ĐỚI';$('map-name').title=m?.description||'';
    const rule=race?.rule;$('rule-label').textContent=rule?(race.water?kiNgoTeams('sides'):`${rule.icon} ${rule.name}`):'';$('rule-label').title=rule?.description||'';$('rule-label').classList.toggle('teams',!!race?.water); // Sơn Tinh – Thủy Tinh: the teams stay on the bar all race
  }
  // Synthesized sound for chaos-v2/v3 twists; returns false so callers fall back to a plain tone.
  // Sound is on unless this viewer turned it off (per-browser preference, key SOUND_KEY).
  function soundPref(){try{return localStorage.getItem(SOUND_KEY)!=='0';}catch{return true;}}
  let stopAmbience=null;
  function startAmbience(){if(stopAmbience||!sound||!audio||audio.state!=='running'||!window.DuckSfx?.ambience)return;stopAmbience=window.DuckSfx.ambience(audio);}
  function endAmbience(){if(stopAmbience){stopAmbience();stopAmbience=null;}}
  const sfxOn=()=>sound&&audio&&audio.state==='running'&&!!window.DuckSfx;
  function sfx(kind){if(sfxOn())window.DuckSfx.play(audio,kind);}
  // Each sound lands with its painter's hit: a cue at race time `at` is queued on the audio clock, converted to real
  // seconds at the current playback speed (slow motion, hit-stop). Pausing cancels the queue; resuming queues it again.
  let sfxAhead=[];
  function realUntil(at){const e=current.active.elapsed;if(at<=e)return 0;const slow=Math.max(0,Math.min(at,slowmoUntil)-e);return hitStop/1000+slow/slowmoRate()+Math.max(0,at-Math.max(e,slowmoUntil));}
  // Every sound of the frame's twists (up to 3 kinds, 6 sounds), plus extras ([kind, race time]) that always play.
  function playSfx(list,extra=[]){
    if(!sfxOn()||!window.DuckSfx.cues)return false;
    const kinds=new Set(),plan=[];
    for(const e of list)for(const [kind,m] of window.DuckSfx.cues(e)){const at=e.time+m*SLOWMO_WINDOW;if(plan.length<6&&(kinds.has(kind)||kinds.size<3)&&!plan.some(p=>p[0]===kind&&Math.abs(p[1]-at)<.01)){kinds.add(kind);plan.push([kind,at]);}}
    if(!plan.length)return false;
    const all=[...extra,...plan],now=current.active.elapsed;for(const [kind,at] of all)window.DuckSfx.play(audio,kind,realUntil(at));
    sfxAhead=[...sfxAhead,...all].filter(([,at])=>at>now);return true;
  }
  function requeueSfx(){if(!sfxOn())return;const now=current.active.elapsed;sfxAhead=sfxAhead.filter(([,at])=>at>now);for(const [kind,at] of sfxAhead)window.DuckSfx.play(audio,kind,realUntil(at));}
  function cancelSfx(keep=false){if(!keep)sfxAhead=[];if(audio)window.DuckSfx?.cancel?.(audio);}
  function closeFinish(r){
    if(!r?.events||r.results.length<2)return false;
    const end=[...r.sample(r.duration)].sort((a,b)=>a.rank-b.rank);return 1-end[1].progress<PHOTO_GAP;
  }
  function playbackRate(t){
    let rate=t<slowmoUntil?slowmoRate():1;
    if(photoFinish&&t>=race.duration-PHOTO_WINDOW){rate=Math.min(rate,PHOTO_RATE);if(!photoActive)startPhoto();}
    return rate;
  }
  function startPhoto(){
    photoActive=true;snapCamera();const water=document.querySelector('.race-water'),box=water.getBoundingClientRect(),line=document.querySelector('.finish-line')?.getBoundingClientRect();
    const top=[...race.results.slice(0,2)].map(r=>nodes[r.id]?.getBoundingClientRect()).filter(Boolean);
    if(line&&top.length&&!reduced.matches){water.style.setProperty('--zoom','1.45');water.style.setProperty('--zoom-in','.16s');water.style.setProperty('--zx',`${Math.round(line.left+line.width/2-box.left)}px`);water.style.setProperty('--zy',`${Math.round(top.reduce((s,r)=>s+r.top+r.height/2-box.top,0)/top.length)}px`);water.classList.add('zoom');}
    water.classList.add('photo-finish');
    const banner=$('twist-banner');banner.replaceChildren(node('span','twist-icon','📸'),node('span','twist-text','SÁT NÚT! CHIẾU CHẬM VẠCH ĐÍCH'));banner.className='twist-banner swap';banner.hidden=false;bannerUntil=race.duration+1;
    say('Ngang nhau! Ngang nhau! Chiếu chậm vạch đích nào!');
  }
  // Jumps are instant in the simulation; on screen the ducks glide there (eased) so a wave
  // visibly sweeps them back and a hook visibly reels the leader in. Results are untouched.
  const GLIDE={whale:{delay:.06,dur:.2},ufo:{delay:.15,dur:.12},dragon:{delay:.05,dur:.22},pirate:{delay:.1,dur:.15},volcano:{delay:.1,dur:.17},wheel:{delay:.17,dur:.1},hook:{delay:.1,dur:.17},wave:{delay:0,dur:.25},rewind:{delay:0,dur:.25},tornado:{delay:.07,dur:.2},blackhole:{delay:.1,dur:.1},ghost:{delay:.03,dur:.2},buoy:{delay:0,dur:.25},dice:{delay:.12,dur:.15},giant:{delay:.05,dur:.18},swap:{delay:.02,dur:.2},flip:{delay:0,dur:.2},portal:{delay:.09,dur:.03},xeom:{delay:.03,dur:.2},toad:{delay:.12,dur:.12}};let glides={};
  // Ducks thrown back by a tornado are lifted and twirled; by a black hole they shrink into it and pop out behind
  // (CSS, real time, lasting the slow motion). A buoy bounce hops the duck forward three times; a wave tumbles its
  // victims, a hook yanks one, a flip somersaults both, a dragon tosses, a kraken drags under.
  // [class, direction of the move it decorates (0 either way)]; events without moves decorate the ducks they hit.
  const BODY_FX={tornado:['swept',-1],blackhole:['swallowed',-1],buoy:['bouncy',1],ufo:['swept',-1],wave:['tumbled',-1],hook:['hooked',-1],flip:['flipped',0],dragon:['tossed',-1],kraken:['dunked',-1],portal:['warped',0],xeom:['riding',1]};
  function sweep(event){
    const [cls,dir]=BODY_FX[event.copied||event.skill]||[];if(!cls||reduced.matches)return;
    const ids=event.after?Object.keys(event.after).filter(id=>{const d=event.after[id]-event.before[id];return (dir?d*dir:Math.abs(d))>1e-9;}):(event.affectedIds||[]).filter(id=>event.outcomes?.[id]==='hit');
    for(const id of ids)if(nodes[id]){const n=nodes[id];n.classList.remove(cls);void n.offsetWidth;n.classList.add(cls);setTimeout(()=>n.classList.remove(cls),slowmoMs()+100);}
  }
  // Boosts show how many ducks they overtook: "⏩ +N" pops over the duck once the move is done
  // (a jump right after its glide, a surge such as wind, dolphin or rocket when it has run).
  let gains=[];
  function scheduleGain(event){
    if(event.type==='passive')return; // chaos-v22: its own pop already says how far it went
    const id=event.actorId,moved=event.after?.[id]>event.before?.[id]+1e-9,surge=event.outcome==='boost';
    if(!Number.isInteger(id)||!event.ranksBefore||!(moved||surge))return;
    const at=Math.min(race.duration,event.time+(surge?1.2:.3)),gain=event.ranksBefore[id]-race.sample(at)[id].currentRank;
    if(gain>0)gains.push({id,at,gain});
  }
  function showGains(elapsed){
    if(!gains.length)return;
    gains=gains.filter(g=>{if(elapsed<g.at)return true;const n=nodes[g.id];if(n){n.querySelector('.racer-gain')?.remove();const badge=node('span','racer-gain',`⏩ VƯỢT +${g.gain}`);n.append(badge);setTimeout(()=>badge.remove(),slowmoMs());}return false;});
  }
  // Every duck an attack lands on flashes white for a beat.
  function flashHits(event){
    if(reduced.matches)return;
    const hit=event.outcomes?Object.entries(event.outcomes).filter(([,o])=>o==='hit').map(([id])=>Number(id))
      :event.outcome==='hit'||event.outcome==='bust'?[event.type==='hazard'||event.outcome==='bust'?event.actorId:event.targetId]:event.outcome==='reflected'?[event.actorId]:[];
    for(const id of hit)if(nodes[id]){const n=nodes[id];n.classList.remove('hit-flash');void n.offsetWidth;n.classList.add('hit-flash');setTimeout(()=>n.classList.remove('hit-flash'),400);}
  }
  function startGlides(event,pre){
    sweep(event);flashHits(event);
    if(!event.before||!event.after)return;
    const g=GLIDE[event.copied||event.skill||event.type]||{delay:0,dur:.18};
    for(const [id,d] of Object.entries(event.after))if(Math.abs(d-event.before[id])>1e-9&&pre[id])glides[id]={from:pre[id].progress,start:event.time+g.delay,end:event.time+g.delay+g.dur};
  }
  // Winding river (drawing only): ducks bob along the map's bend, straight at the start and at the finish.
  const bendAt=p=>{const b=race?.map?.bend;if(!b?.amp)return 0;const u=Math.max(0,Math.min(1,p));return b.amp*Math.sin(u*Math.PI*2*b.waves+.6)*Math.sin(u*Math.PI);};
  function glided(r,elapsed){
    const g=glides[r.id];if(!g)return r.progress;
    if(elapsed>=g.end){delete glides[r.id];return r.progress;}
    const t=Math.max(0,(elapsed-g.start)/(g.end-g.start));return g.from+(r.progress-g.from)*(1-(1-t)**3);
  }
  function hideBanner(){bannerUntil=0;const banner=$('twist-banner');if(banner)banner.hidden=true;}
  // chaos-v21 passives: the badge greys, a tag pops over the duck at once; the banner waits its turn (passiveQueue) so it
  // never cuts a skill banner. 🐚's block already reads on the skill's own banner; a passive that did nothing only logs.
  const NEEDS_SKILL=new Set(['carapace','payback','recharge']),passiveRace=()=>!!engineFor(race?.version)?.tuning?.passive;let passiveQueue=[],passiveBadges=[];const PASSIVE_NEWS=3;
  // A badge is spent once its passive fired in the race on screen, once the window closed, or from the start when it never
  // can (no skill this round for 🐚/🪃/🔋; 🎯 in a race without a room, where no key reaches the river). Every frame, so a
  // race swapped for one with a late cast re-greys. The pop tag goes after its 1.4 s even when animations are off.
  function syncPassiveBadges(elapsed){
    const P=passiveBadges.length&&engineFor(race?.version)?.tuning?.passive;if(!P)return;
    const late=elapsed>race.duration*P.to,fired=new Set(),a=current.active;
    for(const e of race.events){if(e.time>elapsed+1e-8)break;if(e.type==='passive')fired.add(e.actorId);}
    passiveBadges.forEach((b,id)=>{const t=race.racers[id]?.trait?.id,spent=late||fired.has(id)||race.rule?.id==='noskill'&&NEEDS_SKILL.has(t)||t==='dodger'&&!!a&&!a.lineup?.dodges;if(b.classList.contains('used')!==spent){b.classList.toggle('used',spent);b.classList.toggle('armed',!spent);}});
  }
  function passiveFired(event,live){
    if(!live||event.outcome==='none')return;
    const racer=nodes[event.actorId];if(racer){racer.querySelector('.passive-pop')?.remove();const tag=event.label.includes(', ')?event.label.split(', ').at(-1):event.label;const pop=node('span','passive-pop',`${event.icon} ${tag}`);racer.append(pop);setTimeout(()=>pop.remove(),1400);}
    if(event.passive!=='carapace')passiveQueue.push(event); // 🐚's block reads on the skill's own banner
  }
  function drawEvents(elapsed){
    if(!race.events)return;
    syncPassiveBadges(elapsed);
    let changed=false;const fresh=[];
    while(eventCursor<race.events.length&&race.events[eventCursor].time<=elapsed+1e-8){const event=race.events[eventCursor];if(LANE_FX[event.type]){if(phase==='running'&&elapsed-event.time<.3)LANE_FX[event.type](event,elapsed);eventCursor++;continue;}$('event-history').append(eventItem(event));if(event.type==='passive')passiveFired(event,phase==='running'&&elapsed-event.time<.3);if(phase==='running'&&elapsed-event.time<.3){const pre=race.sample(Math.max(0,event.time-.051));startGlides(event,pre);scheduleGain(event);if(event.type!=='sides')visuals?.event(event,currentSample,elapsed,pre);if(event.type==='skill'||event.type==='hazard'||event.type==='duel'||event.type==='toad'||event.type==='sides'||event.type==='ogre'||event.type==='tuthuc'||event.type==='gift'&&event.outcome!=='points')fresh.push(event);if(event.type==='duel')duelFx(event,elapsed);}eventCursor++;changed=true;}
    if(passiveQueue.length)passiveQueue=passiveQueue.filter(q=>elapsed-q.time<=PASSIVE_NEWS); // chaos-v22: older than that, the pop and the feed have told it
    if(fresh.length){showBanner(fresh);const shown=fresh.at(-1); // chaos-v22: a 🍀 gust this banner already tells (a hazard, a bomb, a cloud) gets no second one
      if(shown.guard==='charm')passiveQueue=passiveQueue.filter(q=>!(q.passive==='charm'&&q.time===shown.time&&(q.actorId===shown.actorId||q.actorId===shown.targetId)));}
    else if(passiveQueue.length&&elapsed>=bannerUntil){showBanner([passiveQueue.shift()],true);bannerUntil=Math.max(bannerUntil,elapsed+1.2);}
    else if(bannerUntil&&elapsed>=bannerUntil)hideBanner();
    if(changed){const recent=race.events.slice(0,eventCursor).filter(e=>!LANE_FX[e.type]).slice(-3);$('event-feed').replaceChildren(...recent.map(e=>node('p','live-event',eventText(e))));}
    const visible=runeSpawns.filter(e=>e.time<=elapsed&&elapsed<e.pickupTime),key=visible.map(e=>e.id).join('|');
    if(key!==runeMarkerKey){runeMarkerKey=key;document.querySelectorAll('.rune-marker').forEach(e=>e.remove());for(const rune of visible){const runway=nodes[rune.actorId]?.parentElement;if(!runway)continue;const marker=node('span','rune-marker',rune.icon);marker.title=rune.label;marker.style.left=`${Math.max(0,Math.min(1,rune.progress))*100}%`;marker.style.translate=`0 ${bendAt(rune.progress).toFixed(1)}px`;runway.append(marker);}}
    renderObstacles(elapsed);renderQuiz(elapsed);toadCall(elapsed);renderSpecials(elapsed);renderFinaleRock(elapsed);flushNarration();
  }
  // chaos-v18 kì ngộ on the river: Sơn Tinh – Thủy Tinh's windows, Thạch Sanh's ogre, Chú Cuội's fog and lies.
  const TIE_COLORS=['#e5484d','#f76b15','#d6409f','#8e4ec6','#0090ff','#30a46c','#ffb224','#12a594'];
  const CUOI_FROM=2/3,CUOI_EVERY=4,CUOI_LIES=['{a} đang bỏ xa cả đoàn, chắc thắng rồi!','{a} vừa bị cá đớp mất, tụt xuống chót!','{a} và {b} đang song song dẫn đầu!','{a} đang ngủ gật giữa dòng kìa!','Tin nóng: {a} vừa đi đường tắt qua gốc đa!','{a} bơi nhanh nhất từ đầu trận tới giờ!','{b} vừa vượt {a} một đoạn dài!'];
  const cuoiFog=elapsed=>race?.rule?.id==='cuoi'&&phase==='running'&&elapsed>=race.duration*CUOI_FROM&&elapsed<race.duration;
  // The same lie on every page: picked from the race seed and the time slot.
  const seeded=k=>{let x=(race.seed^Math.imul(k+1,0x9e3779b1))>>>0;x=Math.imul(x^x>>>16,0x45d9f3b)>>>0;return (x^x>>>16)>>>0;};
  let cuoiSlot=-1,ogreEl=null;
  function renderKiNgo(elapsed,sample){
    const water=document.querySelector('.race-water');
    if(race.sides){const [w,m]=race.sides;water.classList.toggle('water-rising',elapsed>=w.from&&elapsed<w.to);water.classList.toggle('mountain-rising',elapsed>=m.from&&elapsed<m.to);}
    if(ogreEl){const p=race.ogreAt(elapsed);ogreEl.hidden=p===null;
      // It swims in the lane of the duck it chases (the nearest one ahead), at its own place on the course.
      if(p!==null){const prey=sample.filter(r=>r.progress>=p).sort((a,b)=>a.progress-b.progress)[0]||sample.reduce((a,b)=>b.progress>a.progress?b:a),runway=nodes[prey.id]?.parentElement;
        if(runway&&ogreEl.parentElement!==runway)runway.append(ogreEl);ogreEl.style.transform=`translate3d(${(p*runwayWidth).toFixed(1)}px,${bendAt(p).toFixed(1)}px,0)`;}}
    const fog=cuoiFog(elapsed);water.classList.toggle('cuoi-fog',fog);
    if(fog){const slot=Math.floor(elapsed/CUOI_EVERY),n=owners.length;if(slot!==cuoiSlot&&n>1){cuoiSlot=slot;const a=seeded(slot)%n,b=(a+1+seeded(slot+99)%(n-1))%n;
      narrate(`🌫️ Chú Cuội: ${CUOI_LIES[seeded(slot+7)%CUOI_LIES.length].replace('{a}',owners[a]).replace('{b}',owners[b])}`,2);}}
  }
  function measure(){
    // Rects are scaled while zoomed: measure again once the zoom is over (endSlowmo).
    if(document.querySelector('.race-water')?.classList.contains('zoom')){measurePending=true;return;}measurePending=false;
    const world=document.querySelector('.river-world'),runway=$('lanes').querySelector('.runway');
    runwayWidth=runway?.getBoundingClientRect().width||0;viewW=$('river').clientWidth;worldW=world?.offsetWidth||0;
    runwayLeft=runway&&world?runway.getBoundingClientRect().left-world.getBoundingClientRect().left:0;duckHalf=(nodes[0]?.offsetWidth||0)/2;
    mapW=document.querySelector('.race-map')?.clientWidth||0;const box=document.querySelector('.map-view');if(box)box.style.width=`${worldW?(viewW/worldW*mapW).toFixed(1):0}px`;
    layScenery();visuals?.resize();if(race&&current?.active)draw(race.sample(current.active.elapsed));}
  function start(){
    if(viewer||!current||current.active||current.stage!=='picking'||currentSeason()?.closedAt)return;
    // Last round: any star still unused is spent now (covers random picks and older saves).
    if(current.type==='regular'){const forced=participants().map(p=>p.id).filter(id=>T.starForced(current.session,id)&&!starsOf().includes(id));if(forced.length)current.stars=[...starsOf(),...forced];}
    try{T.selectionState(current.session,current.type,current.picks);T.validatePicks(participants(),current.picks);ensureLineup();if(!isLegacy()){const luck=luckByDuck();current.lineup={...plainLineup(current.lineup),...(luck.some(Boolean)?{luck}:{}),...(current.rule?{rule:current.rule}:{}),casts:room?Array(participants().length).fill(null):undefined,...(room?obstacleCrew():{}),...(room&&(current.rule==='gift'||current.rule==='khe')?{gifts:Array(participants().length).fill(false)}:{}),...(room&&current.rule==='buffalo'?{duels:Array(participants().length).fill(null)}:{})};}race=isLegacy()?DuckRaceEngine.createRace(participants().map((_,i)=>A.name(i)),current.session.duration):C3.createRace(participants().map((_,i)=>A.name(i)),current.session.duration,undefined,current.lineup);}catch(e){toast(e.message);return;}
    const lead=COUNTDOWN+introOf(race);roomStartAt=room?room.now()+lead*1000:0;stop();current.active={id:uuid(),seed:race.seed,elapsed:0,countdownLeft:lead,...(isLegacy()?{}:{engine:C3.version,lineup:plainLineup(current.lineup),...(room?{startAt:roomStartAt,pausedMs:0}:{})})};save();beginRace();
  }
  // The race comes into view at the start: the arena's top; on a player's page as far down as puts the last lane just
  // above their control bar (fixed at the bottom of the screen), but never past the top of the river.
  function scrollToRace(){
    const panel=document.querySelector('.arena-panel'),bar=document.querySelector('.race-talk'),lane=$('lanes').lastElementChild;let top=panel.getBoundingClientRect().top+scrollY-16;
    if(viewer&&bar&&lane)top=Math.min(Math.max(top,lane.getBoundingClientRect().bottom+scrollY+8-(innerHeight-bar.offsetHeight)),$('river').getBoundingClientRect().top+scrollY-50);
    scrollTo({top:Math.max(0,top),behavior:reduced.matches?'instant':'smooth'});
  }
  // Kicks off current.active (its countdownLeft seconds of countdown, then the race): the host's start and a player's page.
  function beginRace(){
    phase='countdown';lastTime=performance.now();lastSaved=lastTime;lastTick=Math.ceil(current.active.countdownLeft);sprintAnnounced=false;leadersKey='';render();makeTrack();activateAudio();tone(520);
    $('restore-notice').hidden=true;$('arena-title').textContent='Chuẩn bị xuất phát…';$('race-overlay').hidden=false;$('overlay-number').textContent=String(Math.max(1,lastTick));$('overlay-text').textContent=race.weather?`Chuẩn bị nào! · ${race.weather.icon} ${race.weather.name}`:'Chuẩn bị nào!';$('resume-overlay').hidden=true;$('sprint-label').textContent='ĐANG VÀO VỊ TRÍ';$('live-leaders').replaceChildren();
    introOn=null;marketKey='';giftSending=null;giftTold='';duelSending=null;showIntro(current.active.countdownLeft>COUNTDOWN);
    scrollToRace();
    schedule();
  }
  // Kì ngộ (chaos-v12): before the 3-2-1 the kì ngộ's mascot rises over the river on every page and announces the race's rule (never
  // the duel: that comes as a surprise mid-race, called DUEL_WARN s ahead). Only the countdown grows (startAt moves with it), so the race and the room clock are untouched.
  // chaos-v16 Quà bất ngờ: after Bà Chúa Kho's words her gift market opens GIFT_MARKET s, then the boxes open for the race's
  // engine's giftOpen s (chaos-v17: 8, on a treasure stage; chaos-v16: 3), each at its giftPrice points (chaos-v16: 1).
  const giftOpenOf=version=>engineFor(version)?.giftOpen??3,giftPriceOf=version=>engineFor(version)?.giftPrice??1;
  // chaos-v23: Ăn khế and Chọi trâu use the same market, closed MARKET_CLOSE s before the 3-2-1 (nothing sealed to open).
  const MARKET_CLOSE=3,marketCloseOf=(rule,version)=>rule==='gift'?giftOpenOf(version):MARKET_CLOSE;
  const COUNTDOWN=3,INTRO=6,GIFT_MARKET=8,LONGEST_START=COUNTDOWN+INTRO+GIFT_MARKET+Math.max(MARKET_CLOSE,giftOpenOf(C3.version)),introOf=r=>r?.rule&&engineFor(r.version)?.kiNgo?INTRO+(MARKET_KI_NGO.includes(r.rule.id)?GIFT_MARKET+marketCloseOf(r.rule.id,r.version):0):0;let introOn=null;
  // Each kì ngộ has its own mascot who comes to announce it (art: DuckLaneArt.gods): [name, how they arrive, icon].
  const MASCOTS={chaos:['Hà Bá','giáng thế','🌊'],runes:['Rùa Thần Kim Quy','nổi lên','🐢'],storm:['Thiên Lôi','giáng thế','⚡'],comeback:['Ông Bụt','hiện lên','✨'],
    dense:['Thủy Tinh','dâng nước','🌊'],games:['Chú Cuội','xuống trần','🌕'],reverse:['Tề Thiên Đại Thánh','giáng thế','🐒'],points2:['Thần Tài','gõ cửa','💰'],
    duel2:['Thánh Gióng','xuất trận','🔥'],noskill:['Ngọc Hoàng','ban chiếu','📜'],thriller:['Sơn Tinh','dời núi','⛰️'],
    wind:['Thần Gió','nổi gió','🌬️'],carp:['Cá Chép','vượt Vũ Môn','🐟'],trial:['Trạng Quỳnh','ra đề','🎯'],toad:['Cậu Cóc','kiện trời','🐸'],
    gift:['Bà Chúa Kho','mở kho','🏮'],lucky:['Ông Địa','chấm số','🧧'],thief:['Lý Thông','cướp công','🦹'],jar:['Táo Quân','mở hũ','🏺'],
    thread:['Ông Tơ','se duyên','🧶'],sides:['Sơn Tinh – Thủy Tinh','giao tranh','⛰️'],cuoi:['Chú Cuội','nói dối','🌫️'],ogre:['Thạch Sanh','xuất trận','🏹'],tuthuc:['Từ Thức','lạc tiên giới','🌸'],
    khe:['Chim thần','đến ăn khế','🐦'],buffalo:['Làng Đồ Sơn','mở hội','🐃']};
  // chaos-v18: who Ông Tơ ties together, who stands on which side (the god card names them).
  const kiNgoTeams=id=>id==='thread'&&race.groups?`🧶 ${race.groups.map(g=>g.map(d=>owners[d]).join(' ❤ ')).join(' · ')}`
    :id==='sides'&&race.water?`🌊 Thủy Tinh: ${race.water.map(d=>owners[d]).join(', ')} · ⛰️ Sơn Tinh: ${race.racers.map(r=>r.id).filter(d=>!race.water.includes(d)).map(d=>owners[d]).join(', ')}`:'';
  const mascotOf=id=>{const [name,arrives,icon]=MASCOTS[id]||MASCOTS.chaos;return {name,arrives,icon};};
  const duelPairs=r=>(r?.quizzes||[]).filter(q=>q.vs!==undefined&&q.duck<q.vs);
  function showIntro(on){
    if(on===introOn)return;introOn=on;const o=$('race-overlay');let card=$('god-card');o.classList.toggle('god',on);$('overlay-number').hidden=on;$('overlay-text').hidden=on;
    if(!on){if(card)card.hidden=true;return;}
    if(!card){card=node('div','god-card');card.id='god-card';o.prepend(card);}
    const rule=race.rule,m=mascotOf(rule.id),art=node('div','god-art'),bubble=node('div','god-bubble');o.dataset.god=rule.id;
    art.innerHTML=window.DuckLaneArt?.gods?.[rule.id]||window.DuckLaneArt?.god||'';
    bubble.append(node('small','god-eyebrow',`${m.icon} ${m.name} ${m.arrives} · kì ngộ vòng này`.toLocaleUpperCase('vi-VN')),node('strong','god-rule',`${rule.icon} ${rule.name}`),node('p','god-says',`“${rule.says}”`));
    if(race.weather)bubble.append(node('span','god-weather',`${race.weather.icon} ${race.weather.name}`));
    const teams=kiNgoTeams(rule.id);if(teams)bubble.append(node('p','god-teams',teams));
    card.classList.toggle('big',!!rule.big);card.classList.remove('opening');card.replaceChildren(art,bubble);card.hidden=false;
    say(`${m.name} ${m.arrives}! ${rule.says}`);
  }
  // Hot-potato bomb (chaos-v3): a tick and a flash when it hops to a new leader; in its last second the ticks speed up.
  // Both run on the race clock, so they slow down with slow motion and stop on pause.
  let bombHolder=-1,bombTickAt=0,bombEnds=[];
  function bombFx(holder,t){
    const live=phase==='running';
    if(holder!==bombHolder){
      const n=nodes[holder];if(live&&holder>=0&&bombHolder>=0&&n){sfx('tick');if(!reduced.matches){n.classList.remove('bomb-hop');void n.offsetWidth;n.classList.add('bomb-hop');setTimeout(()=>n.classList.remove('bomb-hop'),500);}}
      bombHolder=holder;
    }
    if(!live||holder<0)return;
    const left=Math.min(...bombEnds.filter(end=>end>t))-t;
    if(left<1&&t-bombTickAt>=.06+.2*left){bombTickAt=t;sfx('tick');}
  }
  // Long river: one eased camera pans the world (start, lanes, finish) and the painted strip together; the effects canvas
  // reads camX too. A player follows their own duck, the host the leader, and from the sprint every page the leader —
  // except in Chú Cuội's fog, where the own duck must stay in view (the leader is hidden).
  function moveCamera(ownP,leadP,elapsed){
    const RC=window.DuckRiverCamera;if(!RC)return;
    const now=performance.now(),dt=phase==='running'||phase==='countdown'?(now-camAt)/1000:0;camAt=now;
    if(photoActive||elapsed>=race.duration){snapCamera();return;}
    const at=p=>Number.isFinite(p)?worldX(p):NaN;
    camX=RC.ease(camX,RC.target({ownX:at(ownP),leadX:at(leadP),sprint:elapsed>=race.sprintStart&&!cuoiFog(elapsed),view:viewW,world:worldW}),dt);showCamera();
  }
  function snapCamera(){camX=Math.max(0,worldW-viewW)||0;showCamera();}
  function showCamera(){const t=`translate3d(${(-camX).toFixed(1)}px,0,0)`;if(t===camShown)return;camShown=t;document.querySelectorAll('.river-world,.scenery-strip').forEach(e=>{e.style.transform=t;});}
  const worldX=p=>runwayLeft+p*runwayWidth+duckHalf;
  function buildMap(){
    const map=document.querySelector('.race-map');shownP=[];dotShown=[];viewShown='';if(!map)return;map.querySelectorAll('.map-dot,.map-ping').forEach(e=>e.remove());
    mapDots=race.racers.map(r=>{const d=node('i',race.water?`map-dot ${race.water.includes(r.id)?'side-thuy':'side-son'}`:'map-dot');d.style.setProperty('--c',A.colors[r.id%A.colors.length]);return d;});map.append(...mapDots);map.hidden=false;
  }
  function clearMap(){const map=document.querySelector('.race-map');if(map){map.hidden=true;map.querySelectorAll('.map-dot,.map-ping').forEach(e=>e.remove());}mapDots=[];dotShown=[];shownP=[];}
  function placeDots(){
    if(!mapW||!worldW)return;const k=mapW/worldW;
    mapDots.forEach((d,id)=>{const p=shownP[id];if(!Number.isFinite(p))return;const t=`translate3d(${(worldX(p)*k).toFixed(1)}px,0,0)`;if(dotShown[id]!==t){dotShown[id]=t;d.style.transform=t;}});
    const v=`translate3d(${(camX*k).toFixed(1)}px,0,0)`,box=document.querySelector('.map-view');if(box&&v!==viewShown){viewShown=v;box.style.transform=v;}
  }
  // Twist focus A: a twist off screen is pinged on the strip at the ducks' mean world x (the camera stays on its duck).
  function pingMap(x){const map=document.querySelector('.race-map');if(!map||map.hidden||!worldW)return;const ping=node('i','map-ping');ping.style.left=`${(x/worldW*100).toFixed(1)}%`;map.append(ping);setTimeout(()=>ping.remove(),1500);}
  // The painting, tiled along the world plus one screen (2:1 tiles as tall as the strip), every other one mirrored.
  function layScenery(){
    const strip=document.querySelector('.scenery-strip'),water=document.querySelector('.race-water'),RC=window.DuckRiverCamera;if(!strip||!water||!RC)return;
    const tileW=2*(water.clientHeight+120),n=RC.tiles(worldW+viewW,tileW),key=`${n}:${tileW}`;if(key===sceneryKey)return;sceneryKey=key;
    strip.style.width=`${Math.max(0,n*tileW-(n-1))}px`;
    strip.replaceChildren(...Array.from({length:n},(_,i)=>{const t=node('i',i%2?'scenery-tile flip':'scenery-tile');t.style.left=`${i*tileW-i}px`;t.style.width=`${tileW}px`;return t;}));
  }
  function draw(sample){
    currentSample=sample;let holder=-1,ownP,leadP;const own=myDuck();
    for(const r of sample){
      if(r.bomb)holder=r.id;
      const view=racerViews[r.id];if(!view)continue;const e=view.element;
      // Exact engine interpolation at the display refresh rate. No CSS easing
      // on this transform: easing chases a moving target and makes overtakes lag.
      const p=glided(r,current.active?.elapsed??race.duration);e.style.transform=`translate3d(${(p*runwayWidth).toFixed(3)}px,${bendAt(p).toFixed(2)}px,0)`;
      shownP[r.id]=p;if(r.id===own)ownP=p;if(r.currentRank===1)leadP=p;
      const boosting=!!r.boosting&&phase==='running',leading=current.active.elapsed>0&&r.currentRank===1;
      const flags=(boosting?1:0)|(leading?2:0)|(r.slowed?4:0)|(r.shielded?8:0)|(r.swapping?16:0)|(r.skillUsed?32:0)|(r.pose==='capsized'?64:0)|(r.pose==='spinning'?128:0)|(r.flying?256:0)|(r.pose==='reversed'?512:0)|(r.pose==='frozen'?1024:0)|(r.pose==='ghost'?2048:0)|(r.pose==='lifted'?4096:0)|(r.pose==='asleep'?8192:0)|(r.pose==='hex'?16384:0)|(r.pose==='giant'?32768:0)|(r.bomb?65536:0)|(r.mirror?131072:0)|(r.pose==='grabbed'?262144:0)|(r.pose==='eating'?1<<19:0)|(r.pose==='greedy'?1<<20:0)|(r.pose==='netted'?1<<21:0)|(r.pose==='startled'?1<<22:0)|(r.dodge==='up'?1<<23:0)|(r.dodge==='down'?1<<24:0)|(r.dodge==='left'?1<<27:0)|(r.dodge==='right'?1<<28:0)|(r.clouded?1<<25:0)|(r.awake?1<<26:0)|(r.away?1<<29:0);
      if(flags!==view.flags){view.flags=flags;e.classList.toggle('boosting',boosting);e.classList.toggle('leading',leading);e.classList.toggle('slowed',!!r.slowed);e.classList.toggle('shielded',!!r.shielded);e.classList.toggle('swapping',!!r.swapping);e.classList.toggle('skill-used',!!r.skillUsed);e.classList.toggle('stunned',!!r.stunned);e.classList.toggle('capsized',r.pose==='capsized');e.classList.toggle('spinning',r.pose==='spinning');e.classList.toggle('flying',!!r.flying);e.classList.toggle('reversed',r.pose==='reversed');e.classList.toggle('frozen',r.pose==='frozen');e.classList.toggle('ghost',r.pose==='ghost');e.classList.toggle('lifted',r.pose==='lifted');e.classList.toggle('asleep',r.pose==='asleep');e.classList.toggle('hex',r.pose==='hex');e.classList.toggle('giant',r.pose==='giant');e.classList.toggle('grabbed',r.pose==='grabbed');for(const c of ['eating','greedy','netted','startled'])e.classList.toggle(c,r.pose===c);for(const k of DODGE_KEYS)e.classList.toggle(`dodge-${k}`,r.dodge===k);e.classList.toggle('clouded',!!r.clouded);e.classList.toggle('awake',!!r.awake);e.classList.toggle('away',!!r.away);e.classList.toggle('has-bomb',!!r.bomb);e.classList.toggle('has-mirror',!!r.mirror);view.stateBadge.textContent=r.pose==='eating'?'🍜':r.pose==='greedy'?'💸':r.pose==='netted'?'🕸️':r.pose==='startled'?'📣':r.clouded?'⛈️':r.awake?'☕':r.pose==='grabbed'?'🐙':r.pose==='asleep'?'💤':r.pose==='hex'?'🐸':r.pose==='giant'?'🍄':r.pose==='lifted'?'🎈':r.pose==='ghost'?'👻':r.pose==='reversed'?'↩️':r.pose==='frozen'?'🧊':r.pose==='capsized'?'🙃':r.pose==='spinning'?'💫':r.flying?'🪽':r.swapping?'🔄':r.shielded?'🛟':r.mirror?'🪞':r.slowed?'💫':boosting?'⚡':'';skillNodes[r.id]?.classList.toggle('skill-used',!!r.skillUsed);}
      // Faces: dizzy when knocked over, silly when spun, cool when flying, grumpy when slowed, party when winning.
      const face=r.pose==='eating'?'😋':r.pose==='greedy'?'🤑':r.pose==='netted'?'😫':r.pose==='startled'?'😳':r.dodge?'😤':r.clouded?'😩':r.awake?'🤩':r.pose==='grabbed'?'😖':r.pose==='asleep'?'😴':r.pose==='hex'?'🐸':r.pose==='giant'?'😈':r.bomb?'😰':r.pose==='lifted'?'😨':r.pose==='ghost'?'😇':r.pose==='reversed'?'😱':r.pose==='frozen'?'🥶':r.pose==='capsized'?'😵':r.pose==='spinning'?'🤪':r.flying?'😎':r.slowed?'😣':current.active.elapsed>=race.duration&&r.rank===1?'🥳':'';
      if(face!==view.face){view.face=face;view.emote.textContent=face;view.emote.classList.toggle('show',!!face);}
      const shown=race.rule?.id==='reverse'?sample.length+1-r.currentRank:r.currentRank;if(view.rank!==shown){view.rank=shown;view.rankBadge.textContent=String(shown);view.rankBadge.title=race.rule?.id==='reverse'?`Vòng đảo ngược · đang tính điểm hạng ${shown}`:`Đang hạng ${shown}`;}
    }
    drawEvents(current.active.elapsed);bombFx(holder,current.active.elapsed);moveCamera(ownP,leadP,current.active.elapsed);placeDots();
    visuals?.draw(sample,current.active.elapsed,{running:phase==='running'});renderKiNgo(current.active.elapsed,sample);
    const back=race.rule?.id==='reverse',ordered=[...sample].sort((a,b)=>back?b.currentRank-a.currentRank:a.currentRank-b.currentRank).slice(0,3), key=ordered.map(r=>r.id).join(',');
    if(cuoiFog(current.active.elapsed)){if(leadersKey!=='fog'){leadersKey='fog';$('live-leaders').replaceChildren(node('span','','🌫️ Mây cây đa che kín sông… ai dẫn thì hỏi Chú Cuội!'));}}
    else if(key!==leadersKey){leadersKey=key;$('live-leaders').replaceChildren(...ordered.map((r,i)=>node('span','',`${['🥇','🥈','🥉'][i]} ${owners[r.id]}`)));}
  }
  function frame(now){
    raf=null;if(!current?.active||!['countdown','running'].includes(phase))return;
    let delta=Math.max(0,(now-lastTime)/1000);lastTime=now;const a=current.active;
    if(phase==='countdown'){
      const consumed=Math.min(delta,a.countdownLeft);a.countdownLeft-=consumed;delta-=consumed;const intro=a.countdownLeft>COUNTDOWN;showIntro(intro);if(intro)renderMarket(a.countdownLeft);const count=Math.max(1,Math.ceil(a.countdownLeft));if(!intro&&count!==lastTick){$('overlay-number').textContent=count;lastTick=count;tone(520);}
      if(a.countdownLeft<=0){phase='running';showIntro(false);if(viewer)scrollToRace();say(window.DuckCommentary?.start(race));$('race-overlay').hidden=true;$('pause').disabled=false;$('river').classList.add('is-running');$('arena-title').textContent='Quạc quạc… tăng tốc nào!';$('arena-label').textContent=current.type==='tie'?'ĐUA PHỤ · KHÔNG CỘNG ĐIỂM':`LƯỢT ${current.session.rounds.length+1} · ĐANG ĐUA`;$('race-status').textContent=race.events?'Skill tự kích hoạt · Theo dõi rune và nhật ký bên trên.':'Cổ vũ cho vịt của bạn — chờ cú bứt phá 5 giây cuối!';$('sprint-label').textContent='CỔ VŨ CHO CHÚ VỊT CỦA BẠN';tone(820,.25);lastTick=-1;}
    }
    if(phase==='running'){
      startAmbience();
      const frozen=hitStop>0;if(frozen)hitStop=Math.max(0,hitStop-delta*1000); // hit-stop: the race holds still a beat on impact
      if(roomClocked()){a.elapsed=Math.min(race.duration,Math.max(a.elapsed,raceTimeAt(roomReal())));if(photoFinish&&a.elapsed>=race.duration-PHOTO_WINDOW&&!photoActive)startPhoto();}
      else a.elapsed=Math.min(race.duration,a.elapsed+(frozen?0:delta*playbackRate(a.elapsed)));if(slowmoUntil&&a.elapsed>=slowmoUntil)endSlowmo();showGains(a.elapsed);const remaining=race.duration-a.elapsed;draw(race.sample(a.elapsed));const timerText=clock(remaining),inSprint=remaining<=5;if(timerText!==lastTimerText){$('timer').textContent=timerText;lastTimerText=timerText;}if(inSprint!==lastSprintState){$('timer').classList.toggle('sprint',inSprint);lastSprintState=inSprint;}
      if(a.elapsed>=race.sprintStart){if(!sprintAnnounced){sprintAnnounced=true;document.querySelector('.race-water')?.classList.add('fog-lifted');$('arena-title').textContent='NƯỚC RÚT! Cơ hội lật ngược!';$('race-status').textContent='⚡ Tăng tốc ngẫu nhiên — vịt cuối vẫn có cơ hội!';tone(950,.2);}$('sprint-label').textContent='⚡ 5 GIÂY CUỐI · BỨT PHÁ!';const second=Math.ceil(remaining);if(second!==lastTick&&second>0){lastTick=second;tone(650,.06);}}
      if(a.elapsed>=race.duration){finish();return;}
    }
    if(now-lastSaved>=500){saveCheckpoint();lastSaved=now;}
    if(viewer)expirePending();renderCasts();renderDodge();schedule();
  }
  function pause(){
    if(!current?.active)return;
    if(phase==='running'){if(roomClocked())current.active.elapsed=Math.min(race.duration,Math.max(current.active.elapsed,raceTimeAt(roomReal())));stop();phase='paused';window.speechSynthesis?.cancel?.();Object.assign(narration,{until:0,pending:null});endAmbience();cancelSfx(true);$('river').classList.remove('is-running');if(currentSample.length)draw(currentSample);$('race-overlay').hidden=false;$('overlay-number').textContent='Ⅱ';$('overlay-text').textContent='Nghỉ quẩy một chút';$('resume-overlay').hidden=false;$('pause').textContent='▶ Tiếp tục';save();}
    else if(phase==='paused'){activateAudio();phase=current.active.countdownLeft>0?'countdown':'running';if(!viewer&&roomClocked()){const a=current.active;a.pausedMs=room.now()-a.startAt-(realTimeOf(a.elapsed)-(a.countdownLeft||0))*1000;}requeueSfx();lastTime=performance.now();lastSaved=lastTime;$('resume-overlay').hidden=true;$('pause').textContent='Ⅱ Tạm dừng';$('pause').disabled=phase==='countdown';$('race-overlay').hidden=phase==='running';$('overlay-number').textContent=String(Math.ceil(current.active.countdownLeft));$('overlay-text').textContent='Chuẩn bị nào!';$('river').classList.toggle('is-running',phase==='running');$('restore-notice').hidden=true;publishRoom();if(phase==='running'){const sprint=current.active.elapsed>=race.sprintStart;$('arena-label').textContent=current.type==='tie'?'ĐUA PHỤ · KHÔNG CỘNG ĐIỂM':`LƯỢT ${current.session.rounds.length+1} · ĐANG ĐUA`;$('arena-title').textContent=sprint?'NƯỚC RÚT! Cơ hội lật ngược!':'Quạc quạc… tăng tốc nào!';$('sprint-label').textContent=sprint?'⚡ 5 GIÂY CUỐI · BỨT PHÁ!':'CỔ VŨ CHO CHÚ VỊT CỦA BẠN';$('race-status').textContent=race.events?'Skill tự kích hoạt · Theo dõi rune và nhật ký bên trên.':'Cổ vũ cho vịt của bạn — chờ cú bứt phá 5 giây cuối!';}schedule();}
  }
  function finish(){
    if(!current.active)return;if(viewer){viewerFinish();return;}stop();const type=current.type,a=current.active;
    const input=roundInput(a,type);
    try{current.session=type==='tie'?T.recordTiebreak(current.session,input):T.recordRound(current.session,input);}catch(e){phase='paused';toast(`Chưa ghi được điểm: ${e.message}`);return;}
    if(engineFor(a.engine)){current.raceReplays??=[];if(!current.raceReplays.some(r=>r.id===a.id))current.raceReplays.push({id:a.id,seed:a.seed,engine:a.engine,...(a.lineup?{lineup:plainLineup(a.lineup)}:{})});}
    endAmbience();
    const photo=photoFinish;finishTalk(race.results);
    current.active=null;current.stage='result';current.stars=[];clearRace();sfx('cheer');save();render();tone(523,.2);tone(659,.2,.17);tone(784,.3,.34);
    const record=(type==='tie'?current.session.tiebreaks:current.session.rounds).at(-1);showRound(record,type,true);
    if(photo&&record.twist!=='reverse')$('result-content').prepend(node('div','photo-finish-card',`📸 PHOTO FINISH · ${playerName(record.entries[0].playerId)} thắng ${playerName(record.entries[1].playerId)} trong gang tấc!`));
  }
  function finishTalk(results){const name=id=>owners[id]||A.name(id),rev=race?.rule?.id==='reverse',order=rev?[...results].reverse():results;say(window.DuckCommentary?.finish(name(order[0].id),order[1]&&name(order[1].id),photoFinish&&!rev,rev));}
  function cheerCard(c){if(!c)return;const card=node('div','cheer-card');card.append(node('strong','',`${c.icon} ${c.title}`),node('p','',c.lines.join('\n')));$('result-content').append(card);}
  function nextLabel(){if(!current)return '';const s=current.session;if(s.rounds.length<s.roundLimit)return `Chọn vịt vòng ${s.rounds.length+1} →`;return outcome().status==='tie'?'Chọn vịt đua phụ →':'Xem tổng kết ngày ↗';}
  function next(){
    if(viewer||!current||current.active)return;close('result-dialog');const status=outcome();
    if(status.status==='resolved'){current.stage='complete';save();render();showFinal();return;}
    clearRace();current.type=status.status==='tie'?'tie':'regular';current.stage='picking';current.picks={};current.pilots=[];current.here=[];current.stars=[];delete current.lineup;if(current.rule)current.rule=drawDayRule(current.rule,current.session,current.type==='tie',ruleHistory(current.seasonId),mildRounds(current));starArmed=false;selected=participants()[0]?.id;save();render();
  }
  function table(headers,rows){const wrap=node('div','result-table-wrap'),t=node('table','result-table'),head=node('thead'),tr=node('tr');headers.forEach(h=>tr.append(node('th','',h)));head.append(tr);const body=node('tbody');rows.forEach(row=>{const r=node('tr',[row.coffee&&'coffee-row',row.mark&&'twist-row'].filter(Boolean).join(' '));row.cells.forEach((cell,i)=>r.append(node('td',i===1?'name':i===row.cells.length-1?'total':'',cell)));body.append(r);});t.append(head,body);wrap.append(t);return wrap;}
  const TRIPS=new Set(['hit','boosted']); // chaos-v13: in the reversed round a lane thing met is a speed pad, as bad as a trip
  const obstacleTally=(race,id)=>{const met=race.events.filter(e=>e.type==='obstacle'&&!e.rune&&e.actorId===id);return met.length?` · né ${met.filter(e=>!TRIPS.has(e.outcome)).length}/${met.length} chướng ngại`:'';};
  // A kì ngộ twist changes how a round scores: the reverse pays the last duck most, points2 doubles everyone.
  // chaos-v16: a hidden value (red number, thief place, jar) or a gift box can lift anyone, so the round's top scorer leads the card.
  const SECRET_TWISTS=new Set(['lucky','thief','jar','gift','thread','sides','ogre','khe','buffalo']);
  const topOf=record=>record.twist==='reverse'?record.entries.at(-1):SECRET_TWISTS.has(record.twist)?record.entries.reduce((a,e)=>e.points>a.points?e:a):record.entries[0];
  const signed=n=>`${n>=0?'+':''}${n}`;
  const jarText=f=>f>0?`×${f}`:`÷${-f}`;
  const giftIcon=id=>boxOf(id)?.icon||'🎁';
  const touched=(record,e)=>record.twist==='sides'||record.twist==='ogre'?T.shareFor(record,e.duckId).bonus>0:record.twist==='lucky'?e.rank===record.place:record.twist==='thief'?e.rank===1||e.rank===record.place:record.twist==='khe'?record.bags.includes(e.duckId):record.twist==='buffalo'?record.bouts.some(b=>b.includes(e.duckId)):record.twist==='gift'&&!!e.gift;
  function twistReveal(record){
    const at=rank=>playerName(record.entries.find(e=>e.rank===rank).playerId);
    if(record.twist==='lucky')return `🔴 Ông Địa chấm số đỏ: hạng ${record.place} → ${at(record.place)} ăn điểm ×3!`;
    if(record.twist==='thief')return `🦹 Lý Thông núp ở hạng ${record.place}: ${at(record.place)} cướp công ${at(1)}, hai bên đổi điểm!`;
    if(record.twist==='jar')return `🏺 Táo Quân mở hũ: ${jarText(record.jar)} điểm cả lượt!`;
    const by=id=>playerName(record.entries.find(e=>e.duckId===id).playerId),n=record.entries.length,pts=id=>n-record.entries.find(e=>e.duckId===id).rank+1;
    const avg=ids=>String(Math.round(ids.reduce((sum,id)=>sum+pts(id),0)/ids.length*10)/10).replace('.',',');
    if(record.twist==='thread')return `🧶 Ông Tơ se duyên: ${record.groups.map(g=>g.map(by).join(' ❤ ')).join(' · ')}, mỗi cặp ăn điểm trung bình!`;
    if(record.twist==='sides'){const son=record.entries.map(e=>e.duckId).filter(id=>!record.water.includes(id)),bonus=T.shareFor(record,record.water[0]).bonus,won=bonus?'Thủy Tinh':T.shareFor(record,son[0]).bonus?'Sơn Tinh':null;
      return `🌊 Thủy Tinh (${record.water.map(by).join(', ')}) trung bình ${avg(record.water)} · ⛰️ Sơn Tinh (${son.map(by).join(', ')}) trung bình ${avg(son)} → ${won?`phe ${won} thắng, mỗi người +2`:'hòa, không phe nào được cộng'}!`;}
    if(record.twist==='ogre')return `🏹 Thạch Sanh diệt chằn tinh: ${by(record.hero)} đứng gần nhất, được ghi công +2!`;
    // chaos-v23: who carried túi 12 gang home (×3) and who fell into the sea; who won each kèo.
    if(record.twist==='khe')return record.bags.length?`🍈 Túi 12 gang: ${record.bags.map(id=>`${by(id)} ${n-pts(id)+1<=Math.floor(n/2)?'×3 vàng':'rơi xuống biển'}`).join(' · ')}!`:'🍈 Không ai tham túi 12 gang: ai cũng +3.';
    if(record.twist==='buffalo')return record.bouts.length?`🐃 Chọi trâu: ${record.bouts.map(b=>{const [w,l]=[...b].sort((x,y)=>pts(y)-pts(x));return `${by(w)} thắng kèo ${by(l)}`;}).join(' · ')} (+3 / −3)!`:'🐃 Hội chọi trâu không ai thách ai.';
    if(record.twist!=='gift')return '';
    const bought=record.entries.filter(e=>e.gift);
    return bought.length?`🎁 Bà Chúa Kho phát quà: ${bought.map(e=>`${playerName(e.playerId)} ${giftIcon(e.gift)} ${boxOf(e.gift)?.name||e.gift}`).join(' · ')}`:'🎁 Bà Chúa Kho mở kho nhưng không ai mua quà.';
  }
  const topNote=(record,e)=>record.twist==='reverse'?'về chót, ăn trọn điểm vòng đảo ngược':`về ${e.rank===1?'nhất':`hạng ${e.rank}`}${record.twist==='lucky'&&e.rank===record.place?', trúng số đỏ':record.twist==='thief'&&e.rank===record.place?', được Lý Thông chia điểm nhất':record.twist==='ogre'&&e.duckId===record.hero?', được Thạch Sanh ghi công':record.twist==='sides'&&T.shareFor(record,e.duckId).bonus?', phe thắng +2':record.twist==='thread'?', ăn điểm chung với cặp':record.twist==='gift'&&e.gift?`, mở quà ${giftIcon(e.gift)}`:record.twist==='khe'?(record.bags.includes(e.duckId)?', túi 12 gang ×3':', túi 3 gang +3'):record.twist==='buffalo'&&T.shareFor(record,e.duckId).bonus>0?', thắng kèo chọi trâu':''}`;
  function scoreRule(record){const n=record.entries.length;
    if(record.twist==='lucky')return `🔴 Số đỏ: điểm như thường (nhất ${n} điểm), riêng hạng trúng số đỏ được ×3`;
    if(record.twist==='thief')return '🦹 Lý Thông cướp công: điểm như thường, hạng bí mật đổi điểm với vịt về nhất';
    if(record.twist==='jar')return `🏺 Hũ nhân bí ẩn: điểm cả lượt ${jarText(record.jar)}${record.jar<0?' (làm tròn lên)':''}`;
    if(record.twist==='thread')return '🧶 Ông Tơ se duyên: mỗi cặp cùng ăn điểm trung bình của cặp (làm tròn lên)';
    if(record.twist==='sides')return '⛰️ Sơn Tinh – Thủy Tinh: điểm như thường, phe có điểm trung bình cao hơn mỗi người +2';
    if(record.twist==='ogre')return '🏹 Thạch Sanh: điểm như thường, vịt được ghi công +2';
    if(record.twist==='khe')return `🍈 Ăn khế trả vàng: túi 3 gang điểm như thường +3; túi 12 gang về top ${Math.floor(n/2)} thì ×3, còn lại 0`;
    if(record.twist==='buffalo')return '🐃 Chọi trâu: điểm như thường, mỗi kèo ai về trên lấy 3 điểm của người kia';
    if(record.twist==='gift')return record.price?`🎁 Quà bất ngờ: điểm như thường, mỗi hộp quà trừ ${record.price} điểm rồi cộng điểm trong hộp, ⭐ nhân đôi cả lượt (âm cũng nhân đôi)`:'🎁 Quà bất ngờ: điểm như thường, mỗi hộp quà trừ 1 điểm, điểm trong hộp không được ⭐ nhân đôi';
    return record.twist==='reverse'?`🔄 Vòng đảo ngược: về chót được ${n} điểm, mỗi hạng trên bớt 1 điểm`:record.twist==='points2'?`⭐ Nhân đôi điểm: nhất ${2*n} điểm, mỗi hạng sau bớt 2 điểm`:`Điểm lượt theo đúng thứ tự chạm vạch đích trên sông: nhất ${n} điểm, mỗi hạng sau bớt 1 điểm`;}
  function showRound(record,type,advance){
    if(!record||current.active)return;
    $('result-emoji').textContent=type==='tie'?'⚖':'🏆';$('result-label').textContent=type==='tie'?'KẾT QUẢ LƯỢT PHÂN ĐỊNH':`KẾT QUẢ LƯỢT ${record.number}/${current.session.roundLimit}`;
    const winner=topOf(record);$('result-title').textContent=playerName(winner.playerId);$('result-subtitle').textContent=`${A.name(winner.duckId)} ${topNote(record,winner)}${type==='regular'?` · ${signed(winner.points)} điểm`:' · Lượt phụ không cộng điểm'}`;
    const totals=new Map(T.standings({...current.session,rounds:type==='regular'?current.session.rounds.slice(0,record.number):current.session.rounds}).map(p=>[p.playerId,p.total]));
    const status=outcome();const rows=record.entries.map(e=>({coffee:type==='tie'&&status.coffeeIds.includes(e.playerId),mark:touched(record,e),cells:type==='regular'?[`#${e.rank}`,playerName(e.playerId),A.name(e.duckId),`${signed(e.points)}${starMark(e,record)}${e.gift?` ${giftIcon(e.gift)}`:''}${giftMath(e,record)}${shareMath(e,record)}`,totals.get(e.playerId)]:[`#${e.rank}`,playerName(e.playerId),A.name(e.duckId),contributionLabel(e.playerId)]}));
    const reveal=twistReveal(record);$('result-content').replaceChildren(...(reveal?[node('p','twist-reveal',reveal)]:[]),table(type==='regular'?[record.twist==='reverse'?'Về đích':'Hạng','Người chơi','Vịt','Điểm lượt','Tổng sau lượt']:['Hạng','Người chơi','Vịt','Kết quả'],rows));
    if(type==='regular'&&!isLegacy())$('result-content').append(node('p','tie-note score-note',`${scoreRule(record)}${record.entries.some(e=>e.star)?(current.session.version>=5?', ⭐ nhân đôi':', ⭐ nhân đôi khi về nửa trên'):''}.`));
    const replay=current.raceReplays?.find(r=>r.id===record.id);
    if(replay){
      const simulation=engineFor(replay.engine).createRace(record.entries.map((_,i)=>A.name(i)),current.session.duration,replay.seed,replay.lineup),picks=Object.fromEntries(record.entries.map(e=>[e.playerId,e.duckId]));
      if(simulation.results.every((r,i)=>r.id===record.entries[i].duckId)){
        const details=node('details','race-recap'),summary=node('summary','',simulation.racers[0].talent?'Thiên phú, skill & diễn biến lượt này':'Skill & diễn biến lượt này'),roster=node('div','recap-skills');
        for(const racer of simulation.racers){const owner=record.entries.find(e=>e.duckId===racer.id);roster.append(node('p','',`${playerName(owner.playerId)} · ${racer.talent?`${racer.talent.icon} ${racer.talent.name} · `:''}${racer.skill.icon} ${racer.skill.name}${obstacleTally(simulation,racer.id)}`));}
        const events=node('ol','recap-events');events.append(...simulation.events.filter(e=>!['obstacle','quiz','riddle','toll'].includes(e.type)).map(e=>eventItem(e,picks)));details.append(summary,roster,events);$('result-content').append(details);
      }
    }
    if(advance&&status.status==='tie')$('result-content').append(node('p','tie-note',`${status.tiedIds.map(playerName).join(', ')} đồng điểm. Đua phụ để phân định thứ hạng cuối${isLegacy()?'':' và mức đóng 60k / 40k'}; tổng điểm không đổi.`));
    else if(advance&&type==='regular'&&current.session.rounds.length<current.session.roundLimit)$('result-content').append(node('p','tie-note',`Thứ tự chọn vịt vòng sau: ${T.selectionOrder(current.session).map(playerName).join(' → ')}.`));
    $('result-next').textContent=advance?nextLabel():'Đóng kết quả';dialogAction=advance?next:()=>close('result-dialog');open('result-dialog');if(advance)window.DuckRaceVisuals?.celebrate($('result-dialog'),reduced.matches);
  }
  function showFinal(){
    if(!current||current.active)return;const status=outcome();if(status.status!=='resolved'){next();return;}
    $('result-emoji').textContent=isLegacy()?'☕':'🍻';$('result-label').textContent=`TỔNG KẾT NGÀY · ${dateLabel(current.session.date)}`;$('result-title').textContent=isLegacy()?'Kết quả cà phê trước mùa giải':'Quỹ mùa giải có thêm 100.000đ phải đóng!';$('result-subtitle').textContent=`Sau ${current.session.roundLimit} vòng${current.session.tiebreaks.length?' và một lượt phân định':''}.${isLegacy()?' Không tính tiền hồi tố.':' Đánh dấu khoản thực nhận trong Quỹ mùa giải.'}`;
    const people=node('div','final-coffee');status.coffeeIds.forEach(id=>people.append(node('strong','',`${playerName(id)}${isLegacy()?'':` · ${money(amountFor(id))}`}`)));
    const rows=T.standings(current.session).map(r=>({coffee:status.coffeeIds.includes(r.playerId),cells:[`#${r.rank}`,r.name,...r.pointsByRound,r.total,contributionLabel(r.playerId)]}));
    $('result-content').replaceChildren(people,table(['Hạng điểm','Người chơi',...current.session.rounds.map(r=>`V${r.number}`),'Tổng',isLegacy()?'Cà phê':'Phải đóng'],rows));
    // A poem, a song or a rap for whoever pays today (the same on every screen), read out by the commentator.
    const cheer=status.coffeeIds.length?window.DuckCommentary?.cheer?.(status.coffeeIds.map(playerName).join(' và '),current.session.id):null;
    if(cheer){cheerCard(cheer);say([cheer.intro,...cheer.lines].join(' '));}
    const awards=dayAwards();
    if(awards.length){const box=node('div','day-awards');box.append(node('h3','','🏅 Danh hiệu trong ngày'));for(const a of awards){const card=node('div','award-card');card.append(node('span','award-icon',a.icon),node('strong','award-title',a.title),node('span','award-who',a.playerIds.map(playerName).join(', ')),node('small','award-detail',a.detail));box.append(card);}$('result-content').append(box);}
    $('result-next').textContent='Về bảng điểm';dialogAction=()=>close('result-dialog');open('result-dialog');
  }
  // Titles need the replayed races; chaos-v1 rounds use a different event format and are skipped.
  function dayAwards(){
    if(!window.DuckAwards)return[];
    const rounds=current.session.rounds.flatMap(record=>{const replay=current.raceReplays?.find(r=>r.id===record.id),engine=replay&&engineFor(replay.engine);if(!engine||engine===C)return[];
      // Rebuilt races that no longer match the stored finish (an older engine build) are left out, as in the recap.
      try{const race=engine.createRace(record.entries.map((_,i)=>A.name(i)),current.session.duration,replay.seed,replay.lineup);
        return race.results.every((r,i)=>r.id===record.entries[i].duckId)?[{race,ownerOf:Object.fromEntries(record.entries.map(e=>[e.duckId,e.playerId]))}]:[];}catch{return[];}});
    return window.DuckAwards.compute(rounds);
  }
  function exportCsv(){
    if(!current)return;const status=outcome(),s=current.session,rows=[['Hạng','Người chơi',...s.rounds.map(r=>`Vòng ${r.number}`),'Tổng điểm',isLegacy()?'Bao cà phê':'Phải đóng (VND)','Ngày']];
    T.standings(s).forEach(r=>rows.push([r.rank,r.name,...r.pointsByRound,r.total,status.status==='resolved'?(isLegacy()?(status.coffeeIds.includes(r.playerId)?'Có':'Không'):amountFor(r.playerId)):'Chưa chốt',s.date]));
    rows.push([],['CHI TIẾT TỪNG LƯỢT'],['Lượt','Hạng','Người chơi','Vịt','Điểm','Sao']);
    s.rounds.forEach(r=>r.entries.forEach(e=>rows.push([r.number,e.rank,playerName(e.playerId),`${A.name(e.duckId)} #${e.duckId+1}`,e.points,e.star?(starDoubled(e,r)?starTimes(r).replace('×','x'):'Có'):''])));
    s.tiebreaks.forEach(r=>r.entries.forEach(e=>rows.push(['Phân định',e.rank,playerName(e.playerId),`${A.name(e.duckId)} #${e.duckId+1}`,0,''])));
    downloadCsv(rows,`vit-dua-ngay-${s.date}.csv`);
  }
  function downloadCsv(rows,filename){const quote=v=>{let text=String(v);if(/^[=+@\-\t\r]/.test(text))text=`'${text}`;return `"${text.replace(/"/g,'""')}"`;};const csv='\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=node('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
  function replaceSeason(season){const index=store.seasons.findIndex(s=>s.id===season.id);if(index<0)throw Error('Không tìm thấy mùa giải.');store.seasons[index]=season;}
  function renderSeason(){
    const season=currentSeason();$('season-strip').hidden=!season;if(!season)return;
    const days=seasonDays(season),sum=S.summary(season,days),pending=days.some(s=>T.coffeeStatus(s).status!=='resolved');
    $('season-label').textContent=season.name;$('season-progress').textContent=`Từ ${dateLabel(season.startedOn)} · ${sum.daysComplete} ngày đã chốt · ${season.closedAt?'Mùa đã kết thúc':'Không giới hạn số ngày'}`;
    $('season-assessed').textContent=money(sum.assessed);$('season-paid').textContent=money(sum.paid);$('season-outstanding').textContent=money(sum.outstanding);
    $('new-day').disabled=!!current.active||!!season.closedAt||pending;$('new-day').title=pending?'Hoàn tất ngày đang chơi trước khi thêm ngày mới.':'';
    $('close-season').disabled=!!current.active||!!season.closedAt||pending||!sum.daysComplete;$('close-season').title=pending?'Hoàn tất ngày đang chơi trước khi chốt mùa.':'';
    $('season-fund').disabled=!!current.active;
    $('cancel-season').hidden=!!season.closedAt;$('cancel-season').disabled=raceRunning();
  }
  function fundContent(season,includeReceipts=true){
    const sum=S.summary(season,seasonDays(season)),fragment=document.createDocumentFragment(),stats=node('div','ledger-summary');
    for(const [label,value] of [['Phải đóng',sum.assessed],['Đã thu thực tế',sum.paid],['Còn thiếu',sum.outstanding]]){const box=node('div');box.append(node('small','',label),node('strong','',money(value)));stats.append(box);}fragment.append(stats);
    fragment.append(table(['Người chơi','Ngày','Chót','Kế chót','Phải đóng','Đã thu','Còn thiếu'],sum.rows.map(r=>({cells:[r.name,r.daysPlayed,r.lastCount,r.penultimateCount,money(r.assessed),money(r.paid),money(r.outstanding)]}))));
    if(includeReceipts){fragment.append(node('h3','fund-day-head','Các khoản theo ngày'));if(!sum.items.length)fragment.append(node('p','empty','Ngày chưa hoàn tất hoặc còn đua phụ sẽ chưa ghi khoản đóng quỹ.'));
      for(const item of [...sum.items].reverse()){
        const label=node('label','fund-receipt'),text=node('span'),check=node('input');check.type='checkbox';check.checked=item.paid;check.dataset.receiptKey=item.key;check.setAttribute('aria-label',`Đã thu ${money(item.amount)} của ${item.name} ngày ${dateLabel(item.date)}`);text.append(node('strong','',`${item.name} · ${money(item.amount)}`),node('small','',`${dateLabel(item.date)} · ${item.position==='last'?'Chót':'Kế chót'}`));
        check.onchange=()=>{try{const fresh=store.seasons.find(s=>s.id===season.id);replaceSeason(S.markPaid(fresh,seasonDays(fresh),item.key,check.checked));save();renderSeason();showFund(season.id);$('fund-content').querySelector(`[data-receipt-key="${item.key}"]`)?.focus({preventScroll:true});}catch(e){check.checked=!check.checked;toast(e.message);}};
        label.append(check,text,node('span','',item.paid?'Đã thu':'Chưa thu'));fragment.append(label);
      }
    }return fragment;
  }
  function showFund(id=current?.seasonId){if(current?.active)return;const season=store.seasons.find(s=>s.id===id);if(!season)return;store.currentSeasonId=season.id;$('fund-title').textContent=`Quỹ · ${season.name}${season.closedAt?' · Đã chốt':''}`;$('fund-content').replaceChildren(fundContent(season));open('fund-dialog');}
  function exportFund(){const season=seasonView();if(!season)return;const sum=S.summary(season,seasonDays(season));const rows=[['Mùa giải',season.name],['Trạng thái',season.closedAt?'Đã chốt':'Đang diễn ra'],[],['Người chơi','Ngày hoàn tất','Lần chót','Lần kế chót','Phải đóng VND','Đã thu VND','Còn thiếu VND'],...sum.rows.map(r=>[r.name,r.daysPlayed,r.lastCount,r.penultimateCount,r.assessed,r.paid,r.outstanding]),[],['Tổng',sum.assessed,sum.paid,sum.outstanding],[],['Ngày','Người chơi','Vị trí','Phải đóng VND','Đã thu']];sum.items.forEach(i=>rows.push([i.date,i.name,i.position==='last'?'Chót':'Kế chót',i.amount,i.paid?'Có':'Chưa']));downloadCsv(rows,`quy-mua-giai-${season.startedOn}.csv`);}
  function requestCloseSeason(){if(current?.active)return;const season=currentSeason();if(!season||season.closedAt)return;try{S.closeSeason(season,seasonDays(season));$('close-season-summary').replaceChildren(node('p','muted',`${season.name}: lịch sử và khoản đã thu sẽ được giữ lại. Mùa mới bắt đầu với quỹ bằng 0.`),fundContent(season,false));open('close-season-dialog');}catch(e){toast(e.message);}}
  function confirmCloseSeason(){if(current?.active)return;const season=currentSeason();if(!season||season.closedAt)return;try{replaceSeason(S.closeSeason(season,seasonDays(season)));save();close('close-season-dialog');render();openSetup('season');}catch(e){toast(e.message);}}
  const raceRunning=()=>phase==='running'||phase==='countdown';
  function requestCancelSeason(){if(raceRunning())return;const season=currentSeason();if(!season||season.closedAt)return;$('cancel-season-summary').textContent=`${season.name}: xóa hẳn ${seasonDays(season).length} ngày đua cùng toàn bộ điểm, kết quả và khoản quỹ của mùa này để đua lại từ đầu. Không khôi phục được.`;open('cancel-season-dialog');}
  function confirmCancelSeason(){
    if(raceRunning())return;const season=currentSeason();if(!season||season.closedAt)return;const names=season.players.map(p=>p.name);
    clearRace();store={...store,seasons:store.seasons.filter(s=>s.id!==season.id),sessions:store.sessions.filter(e=>e.seasonId!==season.id)};
    current=store.sessions.at(-1)||null;store.currentId=current?.session.id??null;store.currentSeasonId=current?.seasonId??null;starArmed=false;
    save();close('cancel-season-dialog');document.querySelector('main').hidden=!current;render();openSetup('season',names); // nothing left: hide the deleted season behind the setup
  }
  function openSetup(mode='season',names=null){
    if(current?.active)return;const season=openSeason();if(mode==='season'&&season){toast('Chốt mùa hiện tại trước khi mở mùa mới.');return;}if(mode==='day'&&!season)return;
    if(mode==='day'&&seasonDays(season).some(s=>T.coffeeStatus(s).status!=='resolved')){toast('Hoàn tất ngày đang chơi trước khi thêm ngày mới.');return;}
    setupMode=mode;$('setup-close').hidden=!current;$('setup-error').textContent='';$('setup-date').value=today();$('setup-duration').value=String(DEFAULT_RACE_SECONDS);$('setup-rounds').value='10';$('setup-season-group').hidden=mode==='day';$('setup-roster-group').hidden=mode==='day';$('setup-names').required=mode==='season';$('setup-names').disabled=mode==='day';$('setup-season-name').required=mode==='season';$('setup-season-name').disabled=mode==='day';
    $('setup-title').textContent=mode==='day'?'Thêm ngày đua mới':'Mở mùa giải mới';$('setup-description').textContent=mode==='day'?`${season.name} · ${season.players.length} người. Điểm ngày mới bắt đầu từ 0, quỹ mùa tiếp tục cộng dồn.`:'Không giới hạn số ngày. Danh sách người chơi giữ nguyên trong mùa.';$('setup-submit').textContent=mode==='day'?'Tạo ngày & chọn vịt ↗':'Tạo mùa & bắt đầu ngày đầu ↗';
    if(mode==='day'){const days=seasonDays(season).sort((a,b)=>a.date.localeCompare(b.date)),last=days.at(-1)?.date;if(last&&last>=$('setup-date').value){const d=new Date(`${last}T12:00:00`);d.setDate(d.getDate()+1);$('setup-date').value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}}
    else{$('setup-season-name').value=`Mùa giải ${store.seasons.length+1}`;if(names)$('setup-names').value=names.join('\n');else if(current)$('setup-names').value=current.session.players.map(p=>p.name).join('\n');}
    open('setup-dialog');
  }
  function create(event){
    event.preventDefault();if(current?.active)return;$('setup-error').textContent='';try{
      const date=$('setup-date').value;let season;
      if(setupMode==='season'){if(openSeason())throw Error('Cần chốt mùa đang mở trước.');season=S.createSeason({name:$('setup-season-name').value,names:$('setup-names').value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean),date});}
      else{season=openSeason();if(!season)throw Error('Không có mùa đang mở.');const days=seasonDays(season);if(days.some(s=>T.coffeeStatus(s).status!=='resolved'))throw Error('Hoàn tất ngày đang chơi trước.');if(days.some(s=>s.date>=date))throw Error('Ngày mới phải sau ngày thi đấu gần nhất và không được trùng ngày.');}
      const duration=Number($('setup-duration').value);if(!(duration>=MIN_RACE_SECONDS))throw Error(`Mỗi lượt đua tối thiểu ${MIN_RACE_SECONDS} giây để kịp xem hết hiệu ứng.`);
      const s=T.createSession({names:season.players.map(p=>p.name),date,duration,roundLimit:Number($('setup-rounds').value)});S.validateSeason(season,[...seasonDays(season),s]);
      if(setupMode==='season')store.seasons.push(season);clearRace();current={seasonId:season.id,session:s,type:'regular',stage:'picking',picks:{},active:null,rule:drawDayRule(null,s,false,ruleHistory(season.id))};store.sessions.push(current);document.querySelector('main').hidden=false;store.currentId=s.id;store.currentSeasonId=season.id;selected=s.players[0].id;save();close('setup-dialog');$('restore-notice').hidden=true;render();showRoomLinks(); // a new day opens with everyone's room link, then the skill table
    }catch(e){$('setup-error').textContent=e.message;}
  }

  // ---- Race room (room.js) ----
  // Host: this browser keeps the tournament and publishes a snapshot after every saved change; players' picks
  // arrive as requests and go through pick() like a click, so the queue order and stars are checked here.
  // Player (?phong=CODE&ten=NAME): follows the snapshot, picks on their turn, plays each race on their own screen.
  function roomSnapshot(){
    if(!current||isLegacy())return null;const a=current.active;
    return {v:1,build:BUILD,fx:slowFx,day:`${currentSeason()?.name||'Vịt Đua'} · Ngày ${dateLabel(current.session.date)}`,session:current.session,type:current.type,stage:current.stage,picks:current.picks,stars:starsOf(),
      lineup:current.lineup||null,rule:current.rule||null,pickDeadline,raceReplays:current.raceReplays||[],active:a&&a.engine?{id:a.id,seed:a.seed,engine:a.engine,lineup:a.lineup,startAt:a.startAt||0,pausedMs:a.pausedMs||0,paused:phase==='paused'}:null};
  }
  function publishRoom(now=false){if(!room||viewer)return;clearTimeout(publishTimer);const send=()=>{Promise.resolve(room?.publish(roomSnapshot())).catch(e=>toast(`Phòng: ${e.message}`));};if(now)send();else publishTimer=setTimeout(send,120);}
  function roomRequest(req){
    if(newerBuild(req?.build))warnNewBuild();
    if(req?.kind==='dodge'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&(req.race===undefined||req.race===a.id))dodgeFor(duck,req.time,req.key);return;}
    if(req?.kind==='riddle'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&req.race===a.id)riddleFor(duck,req.time,req.choice);return;}
    if(req?.kind==='answer'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&req.race===a.id)answerFor(duck,req.time,req.choice);return;}
    if(req?.kind==='play'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&req.race===a.id)playFor(duck,req.time,req.value,req.score);return;}
    if(req?.kind==='gift'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&req.race===a.id)giftFor(duck,req.on===true);return;}
    if(req?.kind==='duel'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&req.race===a.id)duelFor(duck,req.target==null?null:Number.isInteger(req.target)?req.target:-1);return;}
    if(req?.kind==='cast'){const a=current?.active,duck=a?current.picks[req.player]:undefined;if(Number.isInteger(duck)&&(req.race===undefined||req.race===a.id))castFor(duck,typeof req.time==='number'?req.time:a.elapsed,req.targets??req.target);return;}
    if(!current||current.active||current.stage!=='picking'||!req||typeof req.player!=='string')return;
    if(req.kind==='star'){setStar(req.player,req.on===true);return;}
    if(req.kind==='here'){if(!participants().some(p=>p.id===req.player))return;if(!(current.here||[]).includes(req.player))current.here=[...(current.here||[]),req.player];if(lastDealt()===req.player&&!(current.pilots||[]).includes(req.player))current.pilots=[...(current.pilots||[]),req.player];save();return;}
    if(queue().nextPlayerId!==req.player)return; // not their turn (or a stale request)
    starArmed=req.star===true&&current.type==='regular'&&T.starAvailable(current.session,req.player);pick(Number(req.duck),true);
  }
  // ---- chaos-v16 Quà bất ngờ: the gift market ----
  // Each player may buy one sealed box (giftPrice points) from their page (its button or G), and un-buy it, while the
  // market is open. It closes giftOpen s before the 3-2-1 on the room clock: the host takes what reached it by then (never
  // by its own frames, so a hidden host tab still takes it) and every page opens the boxes of the lineup the host
  // published, one after another from GIFT_REVEAL s past the close (time for a buy sent at the last moment to arrive):
  // the window past that, less GIFT_TAIL s left to look at the last one, is shared out: each box gets a slot (at most
  // GIFT_SLOT s), shakes for 60% of it (GIFT_SHAKE..GIFT_SHAKE_MAX s, a longer drum roll when few bought), then pops open.
  const GIFT_REVEAL=.8,GIFT_SLOT=2.4,GIFT_SHAKE=.6,GIFT_SHAKE_MAX=1.4,GIFT_TAIL=1.2,giftCloseAt=a=>a.startAt-(COUNTDOWN+marketCloseOf(a.lineup?.rule,a.engine))*1000;
  const marketOpen=()=>{const a=current?.active;return !!(room&&a?.startAt&&(a.lineup?.gifts||a.lineup?.duels)&&room.now()<giftCloseAt(a));};
  // A box by id: from the race's own engine (chaos-v20 gives 🔀 and 🪝 new words), else the newest, else chaos-v16's (an
  // older saved round's box).
  const boxOf=(id,version=race?.version)=>[engineFor(version),C3,C3v16].map(E=>E?.giftBoxes?.find(b=>b.id===id)).find(Boolean);
  const ownerName=duck=>owners[duck]||A.name(duck);
  // The host takes a market choice: the race (same river, new lineup) swaps in and goes out to the room.
  function marketSwap(lineup){
    const a=current.active;let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch(e){toast(e.message);return false;}
    a.lineup=lineup;swapRace(next);save();publishRoom(true);marketKey='';return true;
  }
  // A box bought or given back; chaos-v23 Ăn khế: túi 12 gang taken or put back (the same flag).
  function giftFor(duck,on){
    const a=current?.active;
    if(viewer||!a?.lineup?.gifts||!['gift','khe'].includes(a.lineup.rule)||!race?.racers[duck]||!marketOpen()||a.lineup.gifts[duck]===on)return false;
    return marketSwap({...plainLineup(a.lineup),gifts:a.lineup.gifts.map((g,i)=>i===duck?on:g)});
  }
  // chaos-v23 Chọi trâu: a duck's owner challenges another duck (null: calls it off). One kèo per duck, first come first
  // served: the host refuses a challenger someone already challenged, and a target already in a kèo.
  function duelFor(duck,target){
    const a=current?.active,d=a?.lineup?.duels;
    if(viewer||!d||a.lineup.rule!=='buffalo'||!race?.racers[duck]||!marketOpen()||d[duck]===target)return false;
    if(target!==null&&(!Number.isInteger(target)||!race.racers[target]||target===duck||d.includes(duck)||d[target]!==null||d.some((t,i)=>t===target&&i!==duck)))return false;
    return marketSwap({...plainLineup(a.lineup),duels:d.map((t,i)=>i===duck?target:t)});
  }
  let marketKey='',giftSending=null,giftTold='',duelSending=null; // this page's buy (or bag) / challenge on its way to the host
  function viewerDuel(target){
    const a=current?.active,duck=myDuck();if(!viewer||!marketOpen()||!Number.isInteger(duck)||!a.lineup.duels)return;
    const base=duelSending?.race===a.id?duelSending.target:a.lineup.duels[duck],want=base===target?null:target;duelSending={race:a.id,target:want,at:performance.now()};marketKey='';
    Promise.resolve(room.send({kind:'duel',player:meId,race:a.id,target:want,build:BUILD})).catch(e=>toast(e.message));
  }
  function viewerGift(){
    const a=current?.active,duck=myDuck();if(!viewer||!marketOpen()||!Number.isInteger(duck)||!a.lineup.gifts)return;
    const base=!!a.lineup.gifts[duck],on=giftSending?.race===a.id?!giftSending.on:!base;giftSending={race:a.id,on,base,at:performance.now()};marketKey='';
    Promise.resolve(room.send({kind:'gift',player:meId,race:a.id,on,build:BUILD})).catch(e=>toast(e.message));
  }
  // One line for the river boxes that open together after GO (and the 🔀 swap mid-race).
  function giftTalk(list){
    const said=list.map(e=>e.box==='swap'?`${ownerName(e.actorId)} đổi chỗ với ${ownerName(e.targetId)}`:`${ownerName(e.actorId)} ${boxOf(e.box)?.says||''}`);
    return `Quà của Bà Chúa Kho: ${said.join(', ')}!`;
  }
  // Under the god's words while the countdown runs: the market (open: its seconds left; your button on your page, only a
  // count on the host's), then Bà Chúa Kho's treasure stage (giftStage): every buyer's sealed box, yours last on your page.
  function renderMarket(cl){
    const card=$('god-card'),a=current.active;if(!card||card.hidden)return;
    if(race?.rule?.id==='khe'||race?.rule?.id==='buffalo'){choiceMarket(card,a,cl,race.rule.id);return;}
    if(race?.rule?.id!=='gift'||!race.gifts)return;
    const open=giftOpenOf(a.engine),left=room&&a.startAt?(giftCloseAt(a)-room.now())/1000:cl-COUNTDOWN-open,since=COUNTDOWN+open-cl,mine=myDuck();
    const state=cl>COUNTDOWN+open+GIFT_MARKET?'soon':left>0?'open':'closed',buyers=race.gifts.flatMap((b,d)=>b?[d]:[]),bought=Number.isInteger(mine)&&!!a.lineup?.gifts?.[mine];
    const order=[...buyers.filter(d=>d!==mine),...buyers.filter(d=>d===mine)],slot=Math.min(GIFT_SLOT,(open-GIFT_REVEAL-GIFT_TAIL)/Math.max(1,order.length)),shake=Math.min(GIFT_SHAKE_MAX,Math.max(GIFT_SHAKE,slot*.6));
    const phases=state==='closed'?order.map((_,k)=>{const t=since-GIFT_REVEAL-k*slot;return t<0?'sealed':t<shake?'shaking':'open';}):[];
    if(giftSending&&(giftSending.race!==a.id||giftSending.on===bought&&bought!==giftSending.base||state==='open'&&performance.now()-giftSending.at>2500||state==='closed'&&giftSending.on===false))giftSending=null;
    const key=[a.id,state,state==='open'?Math.ceil(left):0,buyers.join(','),phases.join(','),bought,giftSending?.on??''].join('|');if(key===marketKey)return;marketKey=key;
    let box=card.querySelector('.gift-market');if(!box){box=node('div','gift-market');box.onclick=e=>{if(e.target.closest('#gift-buy'))viewerGift();};card.querySelector('.god-bubble')?.append(box);}
    if(state!=='closed')giftStage(card,a.id,[],[],mine,0);
    if(state==='soon'){box.replaceChildren(node('strong','gift-market-title','🎁 Chợ quà sắp mở…'));return;}
    if(state==='open'){
      const parts=[node('strong','gift-market-title',`🎁 CHỢ QUÀ · còn ${Math.ceil(left)} giây`)];
      if(Number.isInteger(mine)){const b=node('button','gift-buy',giftSending?(giftSending.on?'Đang gửi: mua quà…':'Đang gửi: trả lại…'):bought?'✅ Đã mua · bấm để trả lại':`🎁 Mua quà – ${giftPriceOf(a.engine)} điểm (phím G)`);b.id='gift-buy';b.type='button';b.setAttribute('aria-pressed',String(bought));parts.push(b);}
      else parts.push(node('span','gift-count',`${buyers.length} người đã mua quà`));
      box.replaceChildren(...parts);return;
    }
    const parts=[node('strong','gift-market-title',buyers.length?'🔒 Chợ đóng · mở quà!':'🔒 Chợ đóng · không ai mua quà')];
    if(giftSending?.on&&!bought)parts.push(node('span','gift-late','⏱ Chợ đóng trước khi máy chủ nhận: bạn không mua quà.'));
    box.replaceChildren(...parts);giftStage(card,a.id,order,phases,mine,shake);
    const told=`${a.id}|${buyers.join(',')}`;if(buyers.length&&phases.every(p=>p==='open')&&giftTold!==told){giftTold=told;narrate(`Bà Chúa Kho mở quà: ${buyers.map(d=>`${ownerName(d)} ${boxOf(race.gifts[d]).name}`).join(', ')}!`,2);}
  }
  // chaos-v23: the Ăn khế and Chọi trâu market under the god's words. Open: your bag (a toggle: its button or G) or a button
  // per rival on your page, a count on the host's. Closed: every page names the choices. The ducks wear them all along.
  function choiceMarket(card,a,cl,rule){
    const khe=rule==='khe',list=khe?a.lineup?.gifts:a.lineup?.duels;if(!list)return;
    const left=room&&a.startAt?(giftCloseAt(a)-room.now())/1000:cl-COUNTDOWN-MARKET_CLOSE,mine=myDuck(),own=Number.isInteger(mine);
    const state=cl>COUNTDOWN+MARKET_CLOSE+GIFT_MARKET?'soon':left>0?'open':'closed';
    if(giftSending&&(giftSending.race!==a.id||!!list[mine]===giftSending.on||state==='open'&&performance.now()-giftSending.at>2500))giftSending=null;
    // a challenge is through, or refused (someone else got that duck first), or lost on the way
    const beaten=t=>t!==null&&(list[t]!==null||list.some((x,i)=>x===t&&i!==mine)||list.includes(mine));
    if(duelSending&&(duelSending.race!==a.id||list[mine]===duelSending.target||beaten(duelSending.target)||state==='open'&&performance.now()-duelSending.at>2500))duelSending=null;
    const key=[a.id,rule,state,state==='open'?Math.ceil(left):0,JSON.stringify(list),giftSending?.on??'',duelSending?.target??''].join('|');if(key===marketKey)return;marketKey=key;
    markDucks();
    let box=card.querySelector('.gift-market');
    if(!box){box=node('div','gift-market');box.onclick=e=>{const b=e.target.closest('button');if(b?.id==='gift-buy')viewerGift();else if(b?.dataset.duck)viewerDuel(Number(b.dataset.duck));};card.querySelector('.god-bubble')?.append(box);}
    const title=t=>node('strong','gift-market-title',t),line=t=>node('span','gift-count',t);
    if(state==='soon'){box.replaceChildren(title(khe?'🍈 Chim thần sắp cho chọn túi…':'🐃 Hội chọi trâu sắp mở…'));return;}
    if(khe){
      const greedy=list.flatMap((on,d)=>on?[d]:[]),bag=own&&!!list[mine];
      if(state==='open'){
        const parts=[title(`🍈 CHỌN TÚI · còn ${Math.ceil(left)} giây`)];
        if(own){const b=node('button','gift-buy',giftSending?'Đang gửi…':bag?'💰 Túi 12 gang · bấm để về túi 3 gang':'🎒 Túi 3 gang (+3) · bấm để may túi 12 gang (phím G)');b.id='gift-buy';b.type='button';b.setAttribute('aria-pressed',String(bag));parts.push(b);}
        else parts.push(line(`${greedy.length} người may túi 12 gang`));
        box.replaceChildren(...parts);return;
      }
      box.replaceChildren(title('🔒 Chim thần cất cánh'),line(greedy.length?`💰 Túi 12 gang: ${greedy.map(ownerName).join(', ')}`:'Ai cũng cầm túi 3 gang'),
        ...(giftSending?[node('span','gift-late',`⏱ Chim thần bay trước khi máy chủ nhận: bạn vẫn cầm túi ${bag?12:3} gang.`)]:[]));
      return;
    }
    const bouts=list.flatMap((t,d)=>t===null?[]:[[d,t]]),said=bouts.map(([c,t])=>`${ownerName(c)} thách ${ownerName(t)}`).join(' · ');
    if(state==='open'){
      const parts=[title(`🐃 HỘI CHỌI TRÂU · còn ${Math.ceil(left)} giây`)],by=own?list.indexOf(mine):-1;
      if(!own)parts.push(line(said||'Chưa ai thách ai'));
      else if(by>=0)parts.push(node('span','duel-note',`🐃 ${ownerName(by)} đã thách bạn!`));
      else for(const r of race.racers){
        const d=r.id;if(d===mine)continue;const isMine=(duelSending?duelSending.target:list[mine])===d,taken=list[d]!==null||list.some((t,i)=>t===d&&i!==mine);
        const b=node('button','duel-pick',isMine?`🐃 ${ownerName(d)} · bấm để huỷ`:taken?`${ownerName(d)} · đã có kèo`:`Thách ${ownerName(d)}`);
        b.type='button';b.dataset.duck=String(d);b.disabled=taken&&!isMine;b.setAttribute('aria-pressed',String(isMine));parts.push(b);
      }
      box.replaceChildren(...parts);return;
    }
    box.replaceChildren(title('🔒 Hội đóng'),line(said?`🐃 ${said}`:'Không ai thách ai'),...(duelSending?[node('span','gift-late','⏱ Hội đóng trước khi máy chủ nhận lời thách của bạn.')]:[]));
  }
  // chaos-v23: the market's choices on the name tags, on every page: 💰 túi 12 gang, 🐃 and the rival of a kèo.
  function markDucks(){
    const a=current?.active,rule=race?.rule?.id;if(!a||(rule!=='khe'&&rule!=='buffalo'))return;
    racerViews.forEach((v,d)=>{
      const label=v?.element.querySelector('.racer-label');if(!label)return;
      const by=a.lineup.duels?.indexOf(d)??-1,rival=rule==='buffalo'?(a.lineup.duels?.[d]??(by>=0?by:null)):null,bag=rule==='khe'&&!!a.lineup.gifts?.[d];
      label.textContent=bag?`💰 ${owners[d]}`:rival!==null?`🐃 ${owners[d]} vs ${owners[rival]}`:owners[d];
      v.element.classList.toggle('greedy',bag);v.element.classList.toggle('in-bout',rival!==null);
    });
  }
  // The treasure stage: built once per race and buyer list; a box's phase then only switches its classes (so an opened
  // box's pop never replays), with a drum tick as it shakes, and what it held, with a chime or a sigh, as it opens.
  const giftKind=box=>box.good===true?'good':box.good===false?'bad':'swap';
  function giftStage(card,raceId,order,phases,mine,shake){
    let stage=card.querySelector('.gift-stage');const id=`${raceId}|${order.join(',')}`;
    card.classList.toggle('opening',order.length>0);if(!order.length){stage?.remove();return;}
    if(stage?.dataset.id!==id){
      stage?.remove();stage=node('div','gift-stage');stage.dataset.id=id;card.append(stage);
      for(const d of order){const slot=node('div','gift-slot');slot.append(node('span','gift-lid','🎁'),node('span','gift-prize'),node('small','gift-owner',ownerName(d)),node('span','gift-what'));stage.append(slot);}
    }
    order.forEach((d,k)=>{
      const slot=stage.children[k],phase=phases[k],box=boxOf(race.gifts[d]),kind=giftKind(box),was=slot.className;
      const cls=`gift-slot ${phase}${phase==='open'?` ${kind}`:''}${d===mine?' mine':''}`;if(was===cls)return;slot.className=cls;
      const late=!was.includes('sealed')&&!was.includes('shaking')&&!/ open/.test(was); // first shown already past sealed: no tones
      if(phase==='shaking'&&!late)for(let i=0;i*.14<shake;i++)tone(240+i*14,.05,i*.14); // the drum roll quickens in pitch
      if(phase==='open'&&!/ open/.test(was)){
        slot.querySelector('.gift-prize').textContent=box.icon;slot.querySelector('.gift-what').textContent=`${box.name} · ${box.says}`;
        if(!late)({good:()=>{tone(880,.1);tone(1320,.16,.09);},bad:()=>{tone(330,.16);tone(247,.28,.14);},swap:()=>{tone(660,.1);tone(440,.12,.1);}})[kind]();
      }
    });
  }
  // ---- Casting (race room): each player casts their own active skill, and may aim it; the host decides when it lands ----
  const castable=id=>!!race?.racers[id]&&!C3.passive.includes(race.racers[id].skill.id);
  const aimable=id=>castable(id)&&C3.targeted.includes(race.racers[id].skill.id);
  // A skill nobody cast by the deadline casts itself at castWindow.auto: the engine's own pick, the same on every page.
  // The last moment to press: a press must land before the skill's own auto cast.
  const castDeadline=id=>Math.min(race.castWindow.to,(race.castWindow.auto?.[id]??Infinity)-CAST_WINDUP-.15);
  // chaos-v9: when a pickpocket took this duck's skill (Infinity: never).
  const stolenAt=id=>race?.events?.find(e=>e.stolen&&e.victimId===id)?.time??Infinity;
  function castState(id){
    const a=current.active,w=race.castWindow,cast=a.lineup.casts[id];if(!castable(id))return 'passive';if(stolenAt(id)<=a.elapsed+1e-8)return 'stolen';
    const t=cast??(a.elapsed>castDeadline(id)?w.auto?.[id]??null:null);
    if(t===null)return a.elapsed<w.from?'wait':'ready';
    return a.elapsed>=t?'done':cast===null&&t-a.elapsed>CAST_WINDUP?'late':'charging';
  }
  // A cast pressed at race time `at` on the player's own page (the host's tab may sit in the background, its race clock
  // stopped) lands a wind-up later, `gap` from every other twist so the race keeps its calm. It waits at most CAST_WAIT
  // for that, so pressing always feels responsive, and lands before its own auto cast and the finale rock.
  function castSlot(duck,at){
    const w=race.castWindow,earliest=Math.max(w.from,at+CAST_WINDUP,current.active.elapsed+.3),finale=race.events.find(e=>e.finale)?.time;
    const busy=race.events.filter(e=>e.scheduled&&!(e.type==='skill'&&e.actorId===duck)).map(e=>e.time);
    const limit=Math.min(race.duration-1.5,earliest+CAST_WAIT,(w.auto?.[duck]??Infinity)-.1,finale===undefined?Infinity:finale-w.gap/2);
    const t=C3.freeSlot(earliest,w.gap,busy,limit);return t>=earliest-1e-9?t:null;
  }
  // How many rivals a duck's skill strikes, so how many its owner may aim at.
  const aimCount=id=>C3.aims?.[race.racers[id].skill.id]??1;
  // One rebuild per cast. `target` (any rivals, one or a list) counts only for a skill that aims.
  function castFor(duck,at=current?.active?.elapsed,target=null){
    const a=current?.active,w=race?.castWindow;
    if(viewer||!a?.lineup?.casts||!w||!castable(duck)||a.lineup.casts[duck]!==null||stolenAt(duck)<=at||!Number.isFinite(at)||at<w.from-.5||at>castDeadline(duck))return false;
    const t=castSlot(duck,at);if(t===null)return false;
    const aim=aimable(duck)?[...new Set([].concat(target??[]))].filter(id=>Number.isInteger(id)&&id!==duck&&race.racers[id]).slice(0,aimCount(duck)):[];
    const lineup={...plainLineup(a.lineup),casts:a.lineup.casts.map((c,i)=>i===duck?t:c),...(!aim.length?{}:{targets:(a.lineup.targets||a.lineup.casts.map(()=>null)).map((x,i)=>i===duck?aim:x)})};
    let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch(e){toast(e.message);return false;}
    a.lineup=lineup;swapRace(next);save();publishRoom(true);return true; // at once: the players' pages need it before the wind-up ends
  }
  // ---- Obstacles (race room, chaos-v4): ↑ jumps, ↓ dives; a key counts for the obstacle a duck meets 1–3 s later ----
  const OBSTACLE_REVEAL=3,OBSTACLE_LEAD=1,OBSTACLE_SHOW=5,CHASE_GAP=14;
  // ---- Race room clock: every page (host and players) reads its race time off the room's clock, so all of them show
  // the same moment, a tab that sat in the background catches up exactly, and every page finishes together. Race time
  // runs 1:1 except in the slow motion after each twist (Cậu Cóc's swap too) and in a photo finish, both worked out from the race itself.
  let slowCache={};
  const roomClocked=()=>!!(room&&current?.active?.startAt);
  const roomReal=()=>{const a=current.active;return (room.now()-a.startAt-(a.pausedMs||0))/1000;};
  function slowParts(){ // [from, to, rate] race-time spans that play slower, in order, not overlapping
    if(slowCache.race===race&&slowCache.fx===slowFx&&slowCache.photo===photoFinish)return slowCache.parts;
    const spans=[];
    for(const e of race.events||[])if(e.type==='skill'||e.type==='hazard'||e.type==='toad'){const last=spans.at(-1),to=e.time+SLOWMO_WINDOW;if(last&&e.time<=last[1]+1e-9)last[1]=Math.max(last[1],to);else spans.push([e.time,to]);}
    let parts=spans.map(([from,to])=>[from,to,slowmoRate()]);
    if(photoFinish){let from=race.duration-PHOTO_WINDOW;const photo=[];for(const [a,b] of spans){if(b<=from)continue;if(a>from)photo.push([from,a,PHOTO_RATE]);from=Math.max(from,b);}if(from<race.duration)photo.push([from,race.duration,PHOTO_RATE]);parts=[...parts,...photo].sort((p,q)=>p[0]-q[0]);}
    slowCache={race,fx:slowFx,photo:photoFinish,parts};return parts;
  }
  function raceTimeAt(real){let at=0,left=Math.max(0,real);for(const [from,to,rate] of slowParts()){if(left<=from-at)return at+left;left-=from-at;const span=(to-from)/rate;if(left<=span)return from+left*rate;left-=span;at=to;}return at+left;}
  function realTimeOf(t){let real=0,at=0;for(const [from,to,rate] of slowParts()){if(t<=from)break;real+=from-at+(Math.min(t,to)-from)/rate;at=Math.min(t,to);if(t<=to)return real;}return real+t-at;}
  // Who steers (players who picked on their own device; the rest get past on luck), and no key pressed yet.
  function obstacleCrew(){
    const n=participants().length,owner=duck=>Object.keys(current.picks).find(p=>current.picks[p]===duck);
    return {pilots:Array.from({length:n},(_,duck)=>(current.pilots||[]).includes(owner(duck))),dodges:Array(n).fill(null),...(C3.duel?{plays:Array(n).fill(null)}:{answers:Array(n).fill(null)}),riddles:Array(n).fill(null)};
  }
  // Host: a key a player pressed, at their own race time. Like a cast, it only changes the race from then on.
  // Keys count until the calm finish (nothing is met after it), so a key still on its way has those last seconds to land.
  const keysUntil=()=>race.calmFrom??race.duration;
  function dodgeFor(duck,t,key){
    const a=current?.active,list=a?.lineup?.dodges?.[duck]||[];
    if(viewer||!a?.lineup?.dodges||!race?.racers[duck]||!raceKeys().includes(key)||!Number.isFinite(t)||t<0||t>keysUntil()||list.length>=MAX_KEYS||list.some(p=>p[0]===t&&p[1]===key))return false;
    const base=plainLineup(a.lineup),lineup={...base,dodges:base.dodges.map((d,i)=>i===duck?[...(d||[]),[t,key]]:d)};
    let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch(e){toast(e.message);return false;}
    a.lineup=lineup;swapRace(next);save();publishRoom(true);return true;
  }
  // Player: the key counts on this page at once (the race swaps in place) and goes to the host, whose race echoes it to
  // every page. Until the host's copy has it, it is merged into what the host sends, so the race never flickers back.
  function lineupSig(l){return JSON.stringify([l?.casts,l?.targets,l?.dodges,l?.answers,l?.riddles,l?.plays,l?.gifts,l?.duels]);}
  const PENDING_MS=6000,samePress=(p,q)=>p[0]===q[0]&&p[1]===q[1];
  function withPending(lineup,fromHost){
    const a=current?.active;if(!lineup?.dodges||!a)return lineup;
    const now=performance.now(),has=p=>(lineup.dodges[p.duck]||[]).some(q=>samePress(q,p.press));
    pendingDodges=pendingDodges.filter(p=>p.race===a.id&&now-p.at<PENDING_MS&&!(fromHost&&has(p)));
    const mine=i=>pendingDodges.filter(p=>p.duck===i&&!has(p)).map(p=>p.press);
    // Never past the host's cap: the host keeps its first MAX_KEYS, so a key past them is one it refused.
    let out=pendingDodges.length?{...lineup,dodges:lineup.dodges.map((d,i)=>mine(i).length?[...(d||[]),...mine(i)].slice(0,MAX_KEYS):d)}:lineup;
    // A quiz answer waits the same way (the host keeps only the first answer, so its own counts once it has one).
    const played=l=>(l.plays?.[quizAnswer.duck]||[]).some(p=>samePress(p,quizAnswer.answer));
    if(quizAnswer&&(quizAnswer.race!==a.id||now-quizAnswer.at>=PENDING_MS||fromHost&&(quizAnswer.play?played(lineup):lineup.answers?.[quizAnswer.duck])))quizAnswer=null;
    if(quizAnswer?.play&&out.plays&&!played(out))out={...out,plays:out.plays.map((x,i)=>i===quizAnswer.duck?[...(x||[]),quizAnswer.answer]:x)};
    else if(quizAnswer&&!quizAnswer.play&&out.answers&&!out.answers[quizAnswer.duck])out={...out,answers:out.answers.map((x,i)=>i===quizAnswer.duck?quizAnswer.answer:x)};
    // ... and so does an answer to a riddle (chaos-v9: a list per duck, as it may get more than one).
    const said=p=>(lineup.riddles?.[p.duck]||[]).some(q=>samePress(q,p.answer));
    pendingRiddles=pendingRiddles.filter(p=>p.race===a.id&&now-p.at<PENDING_MS&&!(fromHost&&said(p)));
    const waiting=pendingRiddles.filter(p=>!said(p));
    if(waiting.length&&out.riddles)out={...out,riddles:out.riddles.map((x,i)=>{const mine=waiting.filter(p=>p.duck===i).map(p=>p.answer);return mine.length?[...(x||[]),...mine]:x;})};
    return out;
  }
  // A key or an answer the host never took (lost on the way, or refused) leaves this page's race once its wait is over,
  // so the page goes back to exactly the host's race.
  function expirePending(){
    const a=current?.active,now=performance.now();if(!a||hostLineup?.id!==a.id)return;
    if(pendingDodges.some(p=>now-p.at>=PENDING_MS)||pendingRiddles.some(p=>now-p.at>=PENDING_MS)||quizAnswer&&now-quizAnswer.at>=PENDING_MS)applyLineup(withPending(hostLineup.lineup,false));
  }
  function viewerDodge(key){
    const duck=myDuck(),a=current?.active;
    if(!viewer||!room||phase!=='running'||!a?.lineup?.dodges||!Number.isInteger(duck)||!race?.racers[duck]||!raceKeys().includes(key)||(a.lineup.dodges[duck]||[]).length>=MAX_KEYS)return;
    const t=Math.round(a.elapsed*100)/100;if(t>keysUntil()||(a.lineup.dodges[duck]||[]).some(p=>p[0]===t&&p[1]===key))return; // the host keeps one of the same
    pendingDodges=[...pendingDodges,{race:a.id,duck,press:[t,key],at:performance.now()}];applyLineup(withPending(hostLineup?.id===a.id?hostLineup.lineup:a.lineup,false));renderDodge();
    Promise.resolve(room.send({kind:'dodge',player:meId,race:a.id,time:t,key})).catch(e=>toast(e.message));
  }
  // What each lane thing of this race looks like (lane-art.js): its drawing comes from the race seed and its place, so
  // every page draws the same. Older races without lanes fall back to the kind alone.
  // The keys a race's lanes take: ↑↓, and ←→ too from chaos-v11.
  const raceKeys=()=>engineFor(current?.active?.engine)?.keys||DODGE_KEYS.slice(0,2);
  let laneLooks=null;const kindById=id=>C3.obstacles.find(o=>o.id===id),keyWord=k=>({up:'nhảy ⬆️',down:'lặn ⬇️',left:'phanh ⬅️',right:'lướt ➡️'})[k]||'';
  const pickOf=k=>Math.imul((Number(race.seed)>>>0)^Math.imul(k+1,0x9e3779b1),0x85ebca6b)>>>16;
  function thingOf(e){
    if(laneLooks?.race!==race)laneLooks={race,list:(race.obstacles||[]).map((o,k)=>'duck' in o?window.DuckLaneArt.look(kindById(o.kind),pickOf(k)):null)};
    return laneLooks.list[e.line]||window.DuckLaneArt.look(kindById(e.obstacle));
  }
  // chaos-v8 quizzes (race rooms): each duck's question opens at its own time for race.quizTime s. A player answers
  // theirs on their own page (click or keys 1–3) and the answer goes to the host like a dodge key; the host's page shows
  // every open question, then how it went. The question comes from the bank (quiz-bank.js) by the race's pick, its right
  // answer at the place the race says.
  const QUIZ_LINGER=2.5;
  // A player's own card closes RESULT_HOLD s after they answer or finish (unanswered: after the race settles it), so the
  // river and the keys are theirs again at once; the race still settles it at the slot's end.
  const RESULT_HOLD=1.2;
  const cardEnd=(q,total,given,done)=>q.vs!==undefined?(done?done.time:q.at+total)+RESULT_HOLD:given?given[0]+RESULT_HOLD:done?done.time+RESULT_HOLD:q.at+total;
  // A duck's slot at a race time: the last one opened by then, else its first (chaos-v12 may give it two, or a duel).
  const quizOf=(duck,elapsed=current?.active?.elapsed)=>{const mine=(race?.quizzes||[]).filter(q=>q.duck===duck);return mine.findLast(q=>elapsed>=q.at)||mine[0]||null;};
  const slotAt=(duck,t)=>(race?.quizzes||[]).find(q=>q.duck===duck&&t>=q.at-1e-6&&t<=q.at+race.quizTime+1e-6)||null;
  const rivalSlot=q=>q?.vs!==undefined?race.quizzes.find(x=>x.duel===q.duel&&x.duck===q.vs)||null:null;
  function quizText(q){
    const bank=window.DuckQuizBank?.bank||[];if(!bank.length)return null;
    const item=bank[q.pick%bank.length],wrong=item.a.slice(1);return {q:item.q,answers:[0,1,2].map(i=>i===q.right?item.a[0]:wrong.shift())};
  }
  const answerOf=(duck,q,lineup=current?.active?.lineup)=>{const inSlot=a=>!!a&&a[0]>=q.at-1e-6&&a[0]<=q.at+race.quizTime+1e-6;
    if(lineup?.plays)return(lineup.plays[duck]||[]).filter(inSlot).sort((x,y)=>x[0]-y[0])[0]||null; // chaos-v12: [time, choice or grade, score]
    const a=lineup?.answers?.[duck];return inSlot(a)?a:null;};
  const quizOpen=(q,elapsed)=>!!q&&elapsed>=q.at&&elapsed<q.at+race.quizTime;
  function quizSettled(elapsed){
    if(quizMeets?.race!==race)quizMeets={race,list:race.events.filter(e=>e.type==='quiz'||e.type==='duel')};
    return (duck,q)=>q&&quizMeets.list.find(e=>(e.type==='duel'?e.ids.includes(duck):e.actorId===duck)&&Math.abs(e.time-q.at-race.quizTime)<.06&&e.time<=elapsed+1e-8)||null;
  }
  function quizNode(id,cls,parent){let n=$(id);if(!n){n=node('div',cls);n.id=id;n.hidden=true;parent.append(n);}return n;}
  function renderQuiz(elapsed){
    const card=quizNode('quiz-card','quiz-card',document.body),board=quizNode('quiz-board','quiz-board',document.querySelector('.race-water'));
    if(!(race?.quizzes||race?.riddles)||!current?.active){card.hidden=true;board.hidden=true;return;}
    const settled=quizSettled(elapsed);
    if(viewer){renderMyQuiz(card,elapsed,settled);board.hidden=true;}else{card.hidden=true;renderQuizBoard(board,elapsed,settled);}
    duelCall(elapsed);
  }
  // chaos-v12 duel arena: DUEL_WARN s before a duel opens, every page hears who fights whom (its two players: their rival).
  const DUEL_WARN=3;let duelCalled='';
  function duelCall(elapsed){
    if(phase!=='running')return;const q=duelPairs(race).find(x=>elapsed>=x.at-DUEL_WARN&&elapsed<x.at),key=q?`${race.seed}|${q.duel}`:'';if(!q||key===duelCalled)return;duelCalled=key;
    const name=id=>owners[id]||A.name(id),me=myDuck(),rival=me===q.duck?q.vs:me===q.vs?q.duck:null;
    narrate(rival!==null?`⚔️ Đấu trường sinh tử sắp mở: bạn đấu với ${name(rival)}! Đúng và nhanh hơn thì cướp đà!`:`⚔️ Đấu trường sinh tử sắp mở: ${name(q.duck)} đấu ${name(q.vs)}!`,3);sfx('ding');
  }
  // chaos-v14 kì ngộ "cóc kiện trời": DUEL_WARN s before the swap, every page hears it coming.
  let toadCalled='';
  function toadCall(elapsed){
    const at=race?.toadAt,key=`${race?.seed}|${at}`;if(phase!=='running'||at===undefined||elapsed<at-DUEL_WARN||elapsed>=at||key===toadCalled)return;toadCalled=key;
    const text='🐸 Cậu Cóc sắp kiện trời: 3 giây nữa con về chót đổi chỗ con dẫn đầu!';toast(text,DUEL_WARN*1000);narrate(text,3);sfx('ding'); // on screen too: a line being read would hold the call back
  }
  // How a duel went, for one side: won, robbed, or both punished.
  const duelVerdict=(e,duck)=>e.outcome==='won'?(e.actorId===duck?'⚔️ Bạn thắng đấu trường, cướp đà!':`😵 ${owners[e.actorId]||A.name(e.actorId)} thắng, bạn bị cướp đà!`):'💀 Cả hai cùng trượt, cùng ăn phạt!';
  // While a duel waits for its verdict: has the rival played yet?
  function rivalNote(q,given){const r=rivalSlot(q),name=owners[q.vs]||A.name(q.vs),done=r&&answerOf(q.vs,r);return given?(done?`${name} cũng xong, chờ phân xử…`:`Chờ ${name}…`):done?`${name} đã xong, nhanh lên!`:`${name} đang chơi…`;}
  // The player's own question: three big answers and the seconds left; once answered, right or wrong at once.
  function renderMyQuiz(card,elapsed,settled){
    const duck=myDuck(),r=Number.isInteger(duck)?riddleShown(duck,elapsed):null,q=r||(Number.isInteger(duck)?quizOf(duck,elapsed):null);
    const own=Number.isInteger(duck)?quizOf(duck,elapsed):null;
    if(gameOf(own)&&(!r||elapsed>=own.at&&elapsed<cardEnd(own,race.quizTime,answerOf(duck,own),settled(duck,own))&&!riddleFor$(duck,elapsed))){renderMyGame(card,own,elapsed,settled(duck,own));return;}
    const done=r?riddleDone(r,elapsed):q&&settled(duck,q),text=q&&quizText(q),total=r?riddleTime():race?.quizTime,given=q&&(r?riddleAnswer(r):answerOf(duck,q));
    const shown=!!text&&elapsed>=q.at&&elapsed<cardEnd(q,total,given,done),duel=!r&&q?.vs!==undefined;
    if(card.hidden===shown)card.hidden=!shown;if(!shown)return;
    const note=duel&&!done?rivalNote(q,given):'';
    const key=`${r?'r':'q'}|${q.duck}|${q.at}|${q.pick}|${given?given[1]:'-'}|${done?done.outcome:''}|${note}`;
    if(card.dataset.key!==key){
      const thrower=r?owners[r.by]||A.name(r.by):'';
      card.dataset.key=key;const verdict=r?(done?`${done.icon} ${done.label}`:given?(given[1]===q.right?`✅ Đúng rồi! Đòn sắp dội ngược vào ${thrower}…`:'❌ Sai rồi! Chờ trời phạt…'):'')
        :duel?(done?duelVerdict(done,duck):given?`${given[1]===q.right?'✅ Đúng rồi!':'❌ Sai rồi!'} ${note}`:note)
        :done?(done.penalty?`${done.icon} ${done.outcome==='late'?'Hết giờ!':'Sai rồi!'} ${done.label}`:`${done.icon} ${done.label}`):given?(given[1]===q.right?'✅ Đúng rồi! Chờ tăng tốc…':'❌ Sai rồi! Chờ trời phạt…'):'';
      const buttons=text.answers.map((t,i)=>{const b=node('button','quiz-answer',`${i+1}. ${t}`);b.type='button';b.disabled=!!given||!!done;
        if(given&&given[1]===i)b.classList.add('chosen');if((given||done)&&i===q.right)b.classList.add('right');b.onclick=()=>answerQuiz(i);return b;});
      card.classList.toggle('riddle',!!r);card.classList.toggle('duel',duel);
      card.replaceChildren(node('div','quiz-head',r?`❓ Đố mẹo của ${thrower} · đúng thì đòn dội ngược, sai là trời phạt`:duel?`⚔️ Đấu trường với ${owners[q.vs]||A.name(q.vs)} · đúng và nhanh hơn thì cướp đà`:'🧠 Đố vui · chọn đúng để tăng tốc, sai là trời phạt'),node('div','quiz-q',text.q),node('div','quiz-answers'),node('div','quiz-foot'));
      card.querySelector('.quiz-answers').append(...buttons);card.querySelector('.quiz-foot').append(node('i','quiz-bar'),node('span','quiz-verdict',verdict));
    }
    const left=Math.max(0,q.at+total-elapsed),bar=card.querySelector('.quiz-bar');bar.style.transform=`scaleX(${(left/total).toFixed(3)})`;
    card.dataset.urgent=String(left>0&&left<2&&!given);
  }
  // chaos-v11: the player's own mini game (mini-games.js) in the quiz card. The page judges it and sends the grade to
  // the host like a quiz answer; the card then shows how the race took it.
  let gameCtl=null;const GAME_GRACE=.5;
  const GAME_UNKNOWN={name:'Thử thách',icon:'🎮',doing:'đang chơi thử thách',how:'tải lại trang để chơi'};
  const gameOf=q=>q?.game&&q.game!=='quiz'?window.DuckMiniGames?.games[q.game]||GAME_UNKNOWN:null;
  const gameOpen=()=>!!gameCtl&&$('quiz-card')?.hidden===false&&quizOpen(gameCtl.q,current?.active?.elapsed);
  function renderMyGame(card,q,elapsed,done){
    const total=race.quizTime,shown=elapsed>=q.at&&elapsed<cardEnd(q,total,answerOf(q.duck,q),done);
    if(card.hidden===shown)card.hidden=!shown;if(!shown)return;
    const g=gameOf(q),key=`g|${race.seed}|${q.duck}|${q.at}|${q.game}`;
    if(card.dataset.key!==key||!gameCtl){
      card.dataset.key=key;card.classList.remove('riddle');card.classList.toggle('duel',q.vs!==undefined);const given=answerOf(q.duck,q);
      try{gameCtl=window.DuckMiniGames.create(q.game,q.pick,{time:total-window.DuckMiniGames.grace,given:given?given[1]:null,onGrade:(grade,score)=>submitAnswer(q,grade,score)});}catch(e){toast(e.message);card.hidden=true;return;}
      gameCtl.q=q;card.replaceChildren(node('div','quiz-head',q.vs!==undefined?`⚔️ Đấu trường với ${owners[q.vs]||A.name(q.vs)} · ${g.icon} ${g.name} · ${g.how}`:`${g.icon} ${g.name} · ${g.how}`),gameCtl.el,node('div','quiz-foot'));
      card.querySelector('.quiz-foot').append(node('i','quiz-bar'),node('span','quiz-verdict',''));
    }
    gameCtl.render(elapsed-q.at);
    const verdict=q.vs!==undefined?(done?duelVerdict(done,q.duck):rivalNote(q,answerOf(q.duck,q))):done?`${done.icon} ${done.label}`:'',v=card.querySelector('.quiz-verdict');if(v.textContent!==verdict)v.textContent=verdict;
    const left=Math.max(0,q.at+total-elapsed);card.querySelector('.quiz-bar').style.transform=`scaleX(${(left/total).toFixed(3)})`;
    card.dataset.urgent=String(left>0&&left<2&&gameCtl.result===null);
  }
  // Everyone's open questions on the host's page (the shared screen), then each one's outcome for a moment.
  function renderQuizBoard(board,elapsed,settled){
    const asks=[...(race.quizzes||[]).filter(q=>q.vs===undefined||q.duck<q.vs).map(q=>({q,total:race.quizTime,done:settled(q.duck,q),duel:q.vs!==undefined})),...(race.riddles||[]).map(q=>({q,total:riddleTime(),done:riddleDone(q,elapsed),riddle:true}))];
    const list=asks.filter(({q,total,done,duel})=>elapsed>=q.at-(duel?DUEL_WARN:0)&&elapsed<q.at+total||done&&elapsed<done.time+QUIZ_LINGER);
    if(board.hidden===!!list.length)board.hidden=!list.length;if(!list.length)return;
    const key=`${race.seed}|`+list.map(i=>`${i.riddle?'r':'q'}${i.q.duck}.${i.q.at}.${i.q.pick}${i.q.game||''}${i.done?i.done.outcome:''}${i.duel&&elapsed<i.q.at?'soon':''}`).join();
    if(board.dataset.key!==key){board.dataset.key=key;board.replaceChildren(...list.map(({q,done,total,riddle,duel})=>{
      const who=owners[q.duck]||A.name(q.duck),game=!riddle&&gameOf(q),text=game?null:quizText(q),bad=done&&(riddle?['wrong','late'].includes(done.outcome):duel?done.outcome!=='won':!!done.penalty);
      const row=node('div',`quiz-row${riddle?' riddle':''}${duel?' duel':''}${done?(bad?' bad':' good'):''}`);row.dataset.end=String(q.at+total);row.dataset.total=String(total);
      if(duel){const vs=owners[q.vs]||A.name(q.vs),what=game?`${game.icon} ${game.name}`:'🧠 Đố vui';
        if(done)row.append(node('strong','',done.outcome==='won'?`⚔️ ${owners[done.actorId]||A.name(done.actorId)} thắng đấu trường, cướp đà của ${owners[done.targetId]||A.name(done.targetId)}!`:`💀 ${who} và ${vs} cùng trượt, cùng ăn phạt!`));
        else if(elapsed<q.at)row.append(node('strong','',`⚔️ Đấu trường sinh tử sắp mở: ${who} ⚔ ${vs} · ${what}`));
        else{row.append(node('strong','',`⚔️ ĐẤU TRƯỜNG: ${who} ⚔ ${vs} · ${what}`));if(text)row.append(node('span','quiz-row-q',text.q),node('span','quiz-row-a',text.answers.map((t,i)=>`${i+1}. ${t}`).join('   ')));row.append(node('i','quiz-bar'));}
        return row;}
      if(done)row.append(node('strong','',`${done.icon} ${who}: ${game?`${game.name} · `:''}${done.label}`));
      else if(game)row.append(node('strong','',`${game.icon} ${who} ${game.doing}`),node('i','quiz-bar'));
      else{row.append(node('strong','',riddle?`❓ ${who} giải đố mẹo của ${owners[q.by]||A.name(q.by)}`:`🧠 ${who} đang giải đố`),node('span','quiz-row-q',text?text.q:''));if(text)row.append(node('span','quiz-row-a',text.answers.map((t,i)=>`${i+1}. ${t}`).join('   ')));row.append(node('i','quiz-bar'));}
      return row;}));}
    for(const row of board.querySelectorAll('.quiz-row:not(.good):not(.bad)')){const bar=row.querySelector('.quiz-bar');if(bar)bar.style.transform=`scaleX(${(Math.max(0,Number(row.dataset.end)-elapsed)/Number(row.dataset.total)).toFixed(3)})`;}
  }
  // Player: the answer counts on this page at once and goes to the host (kept until the host's race has it).
  function answerQuiz(choice){
    const r=riddleFor$(myDuck(),current?.active?.elapsed);if(r){answerRiddle(r,choice);return;}
    const q=quizOf(myDuck());if(!gameOf(q))submitAnswer(q,choice,0);
  }
  // A quiz choice, or a mini game's grade (chaos-v11), for this page's duck while its slot is open.
  function submitAnswer(q,choice,score=0){
    const duck=myDuck(),a=current?.active,plays=!!a?.lineup?.plays;
    const late=gameOf(q)?GAME_GRACE:0;
    if(!viewer||!room||phase!=='running'||!q||q.duck!==duck||!(plays||a?.lineup?.answers)||!Number.isInteger(duck)||!(a.elapsed>=q.at&&a.elapsed<q.at+race.quizTime+late)||answerOf(duck,q))return;
    const t=Math.min(q.at+race.quizTime,Math.max(q.at,Math.round(a.elapsed*100)/100)),points=Math.max(0,Math.min(1000,Math.round(Number(score)||0)));
    quizAnswer={race:a.id,duck,answer:plays?[t,choice,points]:[t,choice],at:performance.now(),play:plays};
    applyLineup(withPending(hostLineup?.id===a.id?hostLineup.lineup:a.lineup,false));renderQuiz(a.elapsed);
    Promise.resolve(room.send(plays?{kind:'play',player:meId,race:a.id,time:t,value:choice,score:points}:{kind:'answer',player:meId,race:a.id,time:t,choice})).catch(e=>toast(e.message));
  }
  // ---- chaos-v9 riddles: a quiz a rival's skill throws at a duck (it may get more than one). Shown like a quiz; the
  // answer goes in lineup.riddles[duck]. Right: the sky punishes the thrower; wrong or late: the duck that answers. ----
  const riddleTime=()=>race?.riddleTime||4;
  // The riddle open for a duck now, or (riddleShown) one whose card is still up (see cardEnd).
  const riddleFor$=(duck,elapsed)=>Number.isInteger(duck)&&Number.isFinite(elapsed)?(race?.riddles||[]).find(q=>q.duck===duck&&elapsed>=q.at&&elapsed<q.at+riddleTime())||null:null;
  const riddleDone=(q,elapsed)=>race.events.find(e=>e.type==='riddle'&&e.actorId===q.duck&&Math.abs(e.time-q.at-riddleTime())<.06&&e.time<=elapsed+1e-8)||null;
  const riddleShown=(duck,elapsed)=>(race?.riddles||[]).find(q=>q.duck===duck&&elapsed>=q.at&&elapsed<cardEnd(q,riddleTime(),riddleAnswer(q),riddleDone(q,elapsed)))||null;
  const riddleAnswer=(q,lineup=current?.active?.lineup)=>(lineup?.riddles?.[q.duck]||[]).filter(a=>a[0]>=q.at-1e-6&&a[0]<=q.at+riddleTime()+1e-6).sort((x,y)=>x[0]-y[0])[0]||null;
  function answerRiddle(q,choice){
    const duck=myDuck(),a=current?.active;
    if(!viewer||!room||phase!=='running'||!a?.lineup?.riddles||riddleAnswer(q))return;
    const t=Math.min(q.at+riddleTime(),Math.max(q.at,Math.round(a.elapsed*100)/100));pendingRiddles=[...pendingRiddles,{race:a.id,duck,answer:[t,choice],at:performance.now()}];
    applyLineup(withPending(hostLineup?.id===a.id?hostLineup.lineup:a.lineup,false));renderQuiz(a.elapsed);
    Promise.resolve(room.send({kind:'riddle',player:meId,race:a.id,time:t,choice})).catch(e=>toast(e.message));
  }
  // Host: a riddle answer, at the player's own race time; the first one per riddle, while it is open.
  function riddleFor(duck,t,choice){
    const a=current?.active,q=Number.isFinite(t)?(race?.riddles||[]).find(x=>x.duck===duck&&t>=x.at-1e-6&&t<=x.at+riddleTime()+1e-6):null;
    if(viewer||!a?.lineup?.riddles||!q||riddleAnswer(q,a.lineup)||![0,1,2].includes(choice))return false;
    const base=plainLineup(a.lineup),lineup={...base,riddles:base.riddles.map((x,i)=>i===duck?[...(x||[]),[t,choice]]:x)};
    let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch(e){toast(e.message);return false;}
    a.lineup=lineup;swapRace(next);save();publishRoom(true);return true;
  }
  // How a riddle went (every page: it comes from a skill): the punishment on whoever takes it, read by the commentator.
  function riddleFx(e,elapsed){
    const v=e.victimId,fx=e.penalty==='lightning'?{...e,type:'skill',skill:'lightning',actorId:v,affectedIds:[v],targetId:v,outcome:e.effect==='hit'?'hit':'immune'}
      :e.penalty==='wave'?{...e,type:'obstacle',actorId:v,key:'up',outcome:'hit',chips:'#e9fbff'}:null;
    if(fx)visuals?.event(fx,currentSample,elapsed,race.sample(Math.max(0,e.time-.051)));
    if(e.effect==='hit')flashHits({type:'hazard',outcome:'hit',actorId:v});
    narrate(window.DuckCommentary?.line(e,id=>owners[id]||A.name(id)),3);sfx({lightning:'thunder',cloud:'rain',wave:'wave'}[e.penalty]||'ding');
  }
  // A toll paid: notes fly from the payer to the gate's owner. Read on those two pages only (they come by the handful).
  function tollFx(e,elapsed){
    if(e.outcome==='paid')visuals?.event({...e,type:'skill',skill:'cash',actorId:e.targetId,targetId:e.actorId,affectedIds:[e.actorId],outcomes:{[e.actorId]:'hit'},outcome:'hit'},currentSample,elapsed,race.sample(Math.max(0,e.time-.051)));
    if([e.actorId,e.targetId].includes(myDuck())){narrate(window.DuckCommentary?.line(e,id=>owners[id]||A.name(id)),2);sfx('cash');}
  }
  const LANE_FX={obstacle:(e,t)=>obstacleFx(e,t),quiz:(e,t)=>quizFx(e,t),riddle:(e,t)=>riddleFx(e,t),toll:(e,t)=>tollFx(e,t)};
  // chaos-v9 on the river: a speed camera's countdown (every page), toll gates across the lanes, the upside-down world.
  const cameraAt=(elapsed,duck)=>(race?.events||[]).find(e=>e.type==='skill'&&e.outcome==='camera'&&e.actorId!==duck&&e.time<=elapsed+1e-8&&elapsed<e.until)||null;
  // The finale rock (vấp đá sát đích) shows itself coming: ~2 s before the trip a rock rises in the leader's lane where
  // the trip happens, so the trip reads as the rule it is, not a glitch. Drawn from the race's own event, the same on
  // every page; it never moves the race clock or the result.
  const FINALE_WARN=2;let finaleKey='';
  function renderFinaleRock(elapsed){
    const e=race.events?.find(x=>x.finale),show=!!e&&elapsed>=e.time-FINALE_WARN&&elapsed<e.time+.6,key=show?`${e.id}:${e.actorId}`:'';
    if(key===finaleKey)return;finaleKey=key;document.querySelectorAll('.finale-rock').forEach(n=>n.remove());
    const runway=show&&nodes[e.actorId]?.parentElement;if(!runway)return;
    if(!document.querySelector('.lane-art-defs'))document.body.insertAdjacentHTML('beforeend',window.DuckLaneArt.defs);
    const p=Math.max(0,Math.min(1,race.sample(e.time).find(r=>r.id===e.actorId)?.progress??1)),m=node('span','obstacle-marker rock low finale-rock');
    m.innerHTML=window.DuckLaneArt.html('rock');m.append(node('span','finale-rock-label','⚠ Đá ngầm!'));m.title='Vấp đá sát đích';m.style.left=`${p*100}%`;m.style.translate=`0 ${bendAt(p).toFixed(1)}px`;runway.append(m);
  }
  function renderSpecials(elapsed){
    const live=e=>e.until!==undefined&&e.time<=elapsed+1e-8&&elapsed<e.until,cam=cameraAt(elapsed,-1);
    $('river').classList.toggle('upside',race.events.some(e=>e.type==='skill'&&e.outcome==='upside'&&live(e)));
    const pill=quizNode('camera-pill','camera-pill',document.querySelector('.race-water'));
    if(pill.hidden===!!cam)pill.hidden=!cam;
    if(cam){const text=`📸 Camera phạt nguội của ${owners[cam.actorId]||A.name(cam.actorId)} · còn ${Math.ceil(cam.until-elapsed)}s · tung skill lúc này bị tịch thu!`;if(pill.textContent!==text)pill.textContent=text;}
    const gates=race.events.filter(e=>e.gate!==undefined&&live(e)),key=gates.map(e=>e.id).join('|');if(key===specialsKey)return;specialsKey=key;
    document.querySelectorAll('.toll-gate').forEach(n=>n.remove());
    for(const g of gates)nodes.forEach((n,i)=>{const runway=n?.parentElement;if(!runway)return;const m=node('span','toll-gate');m.title=`Trạm BOT của ${owners[g.actorId]||A.name(g.actorId)}`;
      m.style.left=`${Math.max(0,Math.min(1,g.gate))*100}%`;m.style.translate=`0 ${bendAt(g.gate).toFixed(1)}px`;if(i===0)m.dataset.top='1';runway.append(m);});
  }
  // Host: a player's answer, at their own race time; only the first one, and only while their question is open.
  function answerFor(duck,t,choice){
    const a=current?.active,q=quizOf(duck);
    if(viewer||!a?.lineup?.answers||!q||a.lineup.answers[duck]||![0,1,2].includes(choice)||!Number.isFinite(t)||t<q.at-1e-6||t>q.at+race.quizTime+1e-6)return false;
    const base=plainLineup(a.lineup),lineup={...base,answers:base.answers.map((x,i)=>i===duck?[t,choice]:x)};
    let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch(e){toast(e.message);return false;}
    a.lineup=lineup;swapRace(next);save();publishRoom(true);return true;
  }
  // Host (chaos-v12): a player's play in one of their slots (a quiz choice or a game's grade, and its score), at their own
  // race time; only the first per slot, while it is open.
  function playFor(duck,t,value,score){
    const a=current?.active,q=Number.isFinite(t)?slotAt(duck,t):null;
    if(viewer||!a?.lineup?.plays||!q||answerOf(duck,q,a.lineup)||![0,1,2].includes(value)||!Number.isInteger(score)||score<0||score>1000)return false;
    const base=plainLineup(a.lineup),lineup={...base,plays:base.plays.map((x,i)=>i===duck?[...(x||[]),[t,value,score]]:x)};
    let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch(e){toast(e.message);return false;}
    a.lineup=lineup;swapRace(next);save();publishRoom(true);return true;
  }
  // A duel nobody won: the sky punishes both sides on the river (the banner and the commentator call the duel itself).
  function duelFx(e,elapsed){if(e.outcome!=='won')e.ids.forEach((id,k)=>skyFx({...e,actorId:id,penalty:e.penalties?.[k],effect:e.effects?.[k]},elapsed));}
  // How a quiz went, on the river: the sky's lightning, a wave's splash, or a speed rune's sparkle (the rain cloud rides
  // the duck on its own). The commentator and the sound are for its owner's page only.
  function quizFx(e,elapsed){skyFx(e,elapsed);
    if(e.actorId===myDuck()){narrate(window.DuckCommentary?.line(e,id=>owners[id]||A.name(id)),2);sfx({lightning:'thunder',cloud:'rain',wave:'wave'}[e.penalty]||(['right','excellent'].includes(e.outcome)?'ding':'sparkle'));}
  }
  function skyFx(e,elapsed){
    const fx=e.penalty==='lightning'?{...e,type:'skill',skill:'lightning',affectedIds:[e.actorId],targetId:e.actorId,outcome:e.effect==='hit'?'hit':'immune'}
      :e.penalty==='wave'?{...e,type:'obstacle',key:'up',outcome:'hit',chips:'#e9fbff'}:e.penalty?null:{...e,type:'obstacle',rune:'speed',key:'up',outcome:'grabbed'};
    if(fx)visuals?.event(fx,currentSample,elapsed,race.sample(Math.max(0,e.time-.051)));
    if(e.penalty&&e.effect==='hit')flashHits({type:'hazard',outcome:'hit',actorId:e.actorId});
  }
  // chaos-v13: the reversed round makes every lane thing a speed pad (drawn with a ⚡ glow): the last scores most, so dodge it.
  const padsOn=()=>race?.rule?.id==='reverse'&&!!engineFor(race.version)?.tuning?.lane?.boost;
  // The player's pad: the next thing in their lane and its key, then how it went for a moment.
  function renderDodge(){
    const pad=$('dodge-pad'),a=current?.active,duck=myDuck();if(!pad)return;
    const shown=!!(viewer&&a?.lineup?.dodges&&race?.obstacles&&Number.isInteger(duck)&&race.racers[duck]);
    if(pad.hidden===shown)pad.hidden=!shown;if(!shown)return;
    const now=a.elapsed,meets=race.events.filter(e=>e.type==='obstacle'&&e.actorId===duck&&!(race.obstacles[e.line]?.from>now)),quiz=quizOf(duck);
    const keys=raceKeys().length===4?'4':'2';if(pad.dataset.keys!==keys)pad.dataset.keys=keys;
    const ask=riddleFor$(duck,now),asking=!!ask&&!riddleAnswer(ask),playing=!!quiz&&quizOpen(quiz,now)&&!answerOf(duck,quiz);
    if(asking||playing){if(pad.dataset.state!=='idle')pad.dataset.state='idle';const g=!asking&&gameOf(quiz),status=$('dodge-status'),t=g?`${g.icon} Đang chơi ${g.name}`:'🧠 Đang giải đố · bấm 1, 2 hoặc 3';if(status.textContent!==t)status.textContent=t;return;}
    const done=meets.findLast(e=>e.time<=now&&now-e.time<1.2),next=meets.find(e=>e.time>now);
    let state,text,chosen='';
    if(done){const k=thingOf(done),bad=TRIPS.has(done.outcome)||done.outcome==='missed';state=bad?'hit':'pass';
      text=done.rune?(bad?`💨 Hụt ${k.name.toLowerCase()}`:`${k.icon} Ăn ${k.name.toLowerCase()}!`):done.outcome==='hit'?`💥 Vấp ${k.name.toLowerCase()}!`:done.outcome==='boosted'?`🚀 Dính ${k.name.toLowerCase()}, bị đẩy lên!`:`✨ ${done.label}`;}
    else if(!next){state='idle';text='🏁 Hết chướng ngại, về đích thôi!';}
    else{
      const k=thingOf(next),what=`${padsOn()&&!k.rune?'⚡':k.icon} ${k.name} · ${keyWord(k.key)}${k.rune?' để ăn':''}`;
      const press=(a.lineup.dodges[duck]||[]).filter(p=>p[0]>=next.time-OBSTACLE_REVEAL-1e-6&&p[0]<=next.time-OBSTACLE_LEAD+1e-6).at(-1);
      if(next.time-now>OBSTACLE_REVEAL){state='idle';text=`${what} · còn ${Math.ceil(next.time-now)}s`;}
      else if(press){state='pressed';chosen=press[1];text=`${k.icon} ${k.name} · đã chọn ${keyWord(press[1])}`;}
      else if(next.time-now>OBSTACLE_LEAD){state='reveal';text=`${what} · ${(next.time-now-OBSTACLE_LEAD).toFixed(1)}s`;}
      else{state='late';text=`${k.icon} ${k.name} · trễ rồi!`;}
    }
    if(pad.dataset.state!==state)pad.dataset.state=state;const status=$('dodge-status');if(status.textContent!==text)status.textContent=text;
    for(const k of DODGE_KEYS)$(`dodge-${k}`)?.classList.toggle('on',chosen===k);
  }
  // One thing per lane at a time: a lane's next obstacle or rune comes into sight OBSTACLE_SHOW s (race time) before
  // its duck gets there. Then an obstacle is left behind (passed) or knocked (crashed), a rune is eaten (grabbed) or
  // floats by (missed), and 1.2 s later it is gone. Things met in the calm finish never show (the duck swims through).
  function renderObstacles(elapsed){
    if(!race?.obstacles?.length||!('duck' in race.obstacles[0])){if(obstacleNodes.size){obstacleNodes.forEach(m=>m.remove());obstacleNodes.clear();}return;}
    if(obstacleMeets?.race!==race)obstacleMeets={race,at:new Map(race.events.filter(e=>e.type==='obstacle').map(e=>[e.line,e]))};
    const mine=myDuck(),next=new Map();
    for(const e of obstacleMeets.at.values())if(e.time>elapsed&&!(next.get(e.actorId)<=e.time))next.set(e.actorId,e.time);
    // Keyed by place, lane and kind: a cast or a key can move a trap (chaos-v9) to another lane in the rebuilt race.
    const seen=new Set();
    race.obstacles.forEach((o,k)=>{
      const id=`${k}:${o.duck}:${o.kind}`;seen.add(id);
      const e=obstacleMeets.at.get(k),kind=thingOf({line:k,obstacle:o.kind});let m=obstacleNodes.get(id);
      const state=!e||elapsed>e.time+1.2?null:elapsed<e.time?(e.time===next.get(o.duck)&&e.time-elapsed<=OBSTACLE_SHOW&&!(o.from>elapsed)?'shown':null):kind.rune?(e.outcome==='missed'?'missed':'grabbed'):TRIPS.has(e.outcome)?'crashed':'passed';
      const runway=nodes[o.duck]?.parentElement;
      if(!state||!runway){if(m){m.remove();obstacleNodes.delete(id);}return;}
      if(!m){
        if(!document.querySelector('.lane-art-defs'))document.body.insertAdjacentHTML('beforeend',window.DuckLaneArt.defs);
        m=node('span',`obstacle-marker ${kind.look} ${kind.tier}${o.duck===mine?' mine':''}${o.trap!==undefined?' trap':''}${padsOn()&&!kind.rune?' pad':''}`);m.innerHTML=window.DuckLaneArt.html(kind.look);m.title=`${kind.name}: ${keyWord(kind.key)}`;
        obstacleNodes.set(id,m);runway.append(m);
      }
      if(m.dataset.state!==state)m.dataset.state=state;
      // A dash thing chases from behind: until the duck meets it, it rides at the duck's tail, closing in (--chase,
      // CHASE_GAP px per second still to go); then it stays where they met while the duck dashes on.
      const r=state==='shown'&&kind.tier==='behind'&&currentSample?.find(s=>s.id===o.duck),at=r?glided(r,elapsed):e.progress;
      const left=`${Math.max(0,Math.min(1,at))*100}%`;if(m.style.left!==left){m.style.left=left;m.style.translate=`0 ${bendAt(at).toFixed(1)}px`;}
      if(kind.tier==='behind'){const gap=`${r?(Math.max(0,e.time-elapsed)*CHASE_GAP).toFixed(1):0}px`;if(m.style.getPropertyValue('--chase')!==gap)m.style.setProperty('--chase',gap);}
    });
    for(const [id,m] of obstacleNodes)if(!seen.has(id)){m.remove();obstacleNodes.delete(id);}
  }
  // Lane moments get no banner: a spray, bubbles or sparkles, a flash on a trip, and a soft sound for your own duck
  // (the host: trips only). The commentator reads them per person: only your own duck's, on your own page (skills and
  // river events are read the same on every page).
  function obstacleFx(e,elapsed){
    const mine=e.actorId===myDuck(),hit=e.outcome==='hit',thing=thingOf(e);if(mine)narrate(window.DuckCommentary?.line({...e,thing:thing.said},id=>owners[id]||A.name(id)),2);
    visuals?.event({...e,chips:thing.chips},currentSample,elapsed,race.sample(Math.max(0,e.time-.051)));
    if(hit)flashHits({type:'hazard',outcome:'hit',actorId:e.actorId});
    const kind=window.DuckSfx?.kindOf(e);if(kind&&(mine||!viewer&&TRIPS.has(e.outcome))&&performance.now()-obstacleSfxAt>250){obstacleSfxAt=performance.now();sfx(kind);}
  }
  // A new cast only changes the race from its own time on, so the race swaps in place. A page already past it (its clock
  // ran ahead) just catches up: positions jump, nothing already shown is replayed.
  function swapRace(next){
    race=next;eventCursor=race.events.filter(e=>e.time<=current.active.elapsed+1e-8).length;
    passiveQueue=passiveQueue.filter(q=>race.events.some(e=>e.type==='passive'&&e.actorId===q.actorId&&e.passive===q.passive&&e.time===q.time));
    photoFinish=closeFinish(race);runeSpawns=race.events.filter(e=>e.type==='rune-spawn');runeMarkerKey='';bombEnds=race.events.filter(e=>e.outcome==='armed'&&e.fuse).map(e=>e.time+e.fuse);
    markDucks(); // every lineup change comes through here, also on a page that draws no frame
  }
  // The host's race always gets through: if this page's own keys on their way make it one the page cannot run, the
  // host's race runs as it is (a page that refused it would drift on its own to the end, another result on its river).
  function viewerCasts(lineup){hostLineup={id:current.active.id,lineup};const merged=withPending(lineup,true);if(!applyLineup(merged)&&merged!==lineup)applyLineup(lineup);}
  // False when the page cannot run that lineup (it keeps its race).
  function applyLineup(lineup){
    const a=current.active;if(a.lineup&&lineupSig(lineup)===lineupSig(a.lineup))return true;if(!lineupOk(lineup,participants().length,deckOf(a.engine)))return false;
    let next;try{next=engineFor(a.engine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,lineup);}catch{return false;}
    a.lineup=lineup;swapRace(next);$('river').dataset.lineup=lineupSig(lineup); // what this page's race holds (QA checks it against the host's)
    return true;
  }
  const myDuck=()=>viewer&&meId?current?.picks[meId]:undefined;
  // The rivals to aim at, live leaders first. The top ones (as many as the skill strikes) are suggested until the player
  // picks their own. Oldest first: a new pick drops the oldest, and the suggested leader goes last, so it stays longest.
  // Always exactly that many (or every rival): what is lit is what gets struck. Clicking a lit one keeps it longest.
  const rivalsOf=duck=>currentSample.filter(r=>r.id!==duck).sort((p,q)=>p.currentRank-q.currentRank);
  const aimsOf=duck=>{const ids=rivalsOf(duck).map(r=>r.id),own=(castAim||[]).filter(id=>ids.includes(id));return own.length?own:ids.slice(0,aimCount(duck)).reverse();};
  function aimAt(duck,id){
    const n=aimCount(duck),now=aimsOf(duck);
    castAim=[...now.filter(x=>x!==id),id].slice(-n);renderCasts();
  }
  function viewerCast(){
    const duck=myDuck(),a=current?.active;if(!viewer||!room||!a?.lineup?.casts||!Number.isInteger(duck)||!race?.racers[duck]||castState(duck)!=='ready'||performance.now()-castSentAt<2500)return;
    const targets=aimable(duck)?aimsOf(duck):[];
    castSentAt=performance.now();Promise.resolve(room.send({kind:'cast',player:meId,race:a.id,time:Math.round(a.elapsed*1000)/1000,...(targets.length?{targets}:{})})).catch(e=>toast(e.message));renderCasts();
    setTimeout(()=>{if(current?.active&&race?.racers[duck]&&castState(duck)==='ready')toast('Máy chủ chưa nhận lệnh tung skill, bấm lại nhé.',2500);},2700);
  }
  // ← → walk the rivals: a one-target skill aims as it goes; for a multi-target one, Enter (or a click) picks.
  function aimStep(step){
    const duck=myDuck(),buttons=[...$('cast-targets').querySelectorAll('.cast-target')];if(!Number.isInteger(duck)||$('cast-targets').hidden||!buttons.length)return;
    const from=buttons.includes(document.activeElement)?buttons.indexOf(document.activeElement):buttons.findIndex(b=>b.classList.contains('on'));
    const b=buttons[(from+step+buttons.length)%buttons.length];b.focus();if(aimCount(duck)===1)aimAt(duck,Number(b.dataset.duckId));
  }
  // The buttons stay put in lane order, so a press never lands on a reshuffled list: only the rank badges and the aim move.
  function renderTargets(duck,s){
    const box=$('cast-targets'),show=s==='ready'&&aimable(duck);if(box.hidden===show)box.hidden=!show;if(!show)return;
    if(targetsKey!==String(duck)){targetsKey=String(duck);const n=aimCount(duck);box.setAttribute('role',n===1?'radiogroup':'group');
      box.replaceChildren(node('span','cast-aim-label',n===1?'🎯 Nhắm vào':`🎯 Nhắm ${n} con`),...race.racers.filter(r=>r.id!==duck).map(r=>{
      const b=node('button','cast-target');b.type='button';b.dataset.duckId=String(r.id);b.setAttribute('role',n===1?'radio':'checkbox');b.onclick=()=>aimAt(duck,r.id);return b;}),
      node('span','cast-keys',n===1?'← → đổi · Space để tung':'Bấm tên để đổi · ← → Enter · Space để tung'));}
    const rank=Object.fromEntries(rivalsOf(duck).map(r=>[r.id,r.currentRank])),aims=aimsOf(duck);
    for(const b of box.querySelectorAll('.cast-target')){const id=Number(b.dataset.duckId),text=`${['🥇','🥈','🥉'][rank[id]-1]||`#${rank[id]}`} ${owners[id]}`,on=aims.includes(id);
      if(b.textContent!==text)b.textContent=text;if(b.classList.contains('on')!==on){b.classList.toggle('on',on);b.setAttribute('aria-checked',String(on));}}
  }
  function renderCasts(){
    const a=current?.active,button=$('cast');
    if(!a?.lineup?.casts||!race?.castWindow||race.rule?.id==='noskill'){if(button&&!button.hidden){button.hidden=true;$('cast-targets').hidden=true;}return;}
    for(const r of race.racers){const s=castState(r.id),chip=skillNodes[r.id];if(chip&&chip.dataset.cast!==s)chip.dataset.cast=s;racerViews[r.id]?.element.classList.toggle('charging',s==='charging');}
    const duck=myDuck();button.hidden=!Number.isInteger(duck)||!race.racers[duck];if(button.hidden){$('cast-targets').hidden=true;return;}
    const w=race.castWindow,s=castState(duck),skill=race.racers[duck].skill,sent=s==='ready'&&performance.now()-castSentAt<2500,name=`${skill.icon} ${skill.name}`;
    const aims=s==='ready'&&!sent&&aimable(duck)?aimsOf(duck):[],at=aims.length?` → ${rivalsOf(duck).filter(r=>aims.includes(r.id)).map(r=>owners[r.id]).join(', ')}`:'';
    const camera=s==='ready'&&!sent?cameraAt(a.elapsed,duck):null,warn=camera?` · 📸 camera còn ${Math.ceil(camera.until-a.elapsed)}s!`:'';
    const text=s==='stolen'?`🦹 ${name} bị móc mất rồi!`:s==='passive'?`🛡️ ${name} tự kích hoạt`:s==='wait'?`🔒 ${name} · mở sau ${Math.ceil(w.from-a.elapsed)}s`:s==='charging'?`⏳ Đang gồng ${name}…`:s==='done'?`✓ Đã tung ${name}`:s==='late'?`⌛ Hết giờ · máy tung hộ ${name} sau ${Math.ceil(w.auto[duck]-a.elapsed)}s`:sent?'Đang gửi…':`🔥 TUNG ${name}${at}! · còn ${Math.max(0,Math.ceil(castDeadline(duck)-a.elapsed))}s${warn}`;
    if(button.textContent!==text)button.textContent=text;button.disabled=s!=='ready'||sent;button.classList.toggle('ready',s==='ready'&&!sent);button.classList.toggle('charging',s==='charging');button.classList.toggle('camera-warn',!!camera);
    renderTargets(duck,sent?'sent':s);
  }
  function armPickTimer(){
    if(viewer)return;
    // The clock waits while the host has a dialog open (sharing links, reading skills, a result): players may still pick.
    const next=room&&current&&!current.active&&current.stage==='picking'&&!isLegacy()&&!document.querySelector('dialog[open]')?queue().nextPlayerId:null;
    if(next===pickTurn)return;
    clearTimeout(pickTimer);pickTurn=next;pickDeadline=next?room.now()+PICK_SECONDS*1000:0;publishRoom();
    if(next)pickTimer=setTimeout(()=>{if(pickTurn===next&&current?.stage==='picking'&&!current.active&&queue().nextPlayerId===next){toast(`${playerName(next)} chưa chọn kịp, chọn ngẫu nhiên.`,2500);randomPicks();}},PICK_SECONDS*1000);
  }
  function showPickClock(){
    const clock=$('pick-clock');if(!clock)return;
    const picking=current&&!current.active&&current.stage==='picking'&&pickDeadline>0,left=picking?Math.max(0,Math.ceil((pickDeadline-(room?room.now():Date.now()))/1000)):0;
    clock.hidden=!picking;if(picking){clock.textContent=`⏱ ${left}s`;clock.classList.toggle('urgent',left<=2);}
  }
  async function openRoom(code){
    if(viewer||!window.DuckRoom)return;code??=DuckRoom.newCode();
    try{room=await DuckRoom.host(code,{onRequest:roomRequest});roomCode=code;try{localStorage.setItem(ROOM_KEY,code);}catch{}publishRoom();armPickTimer();checkBuild();}
    catch(e){room=null;roomCode=null;toast(`Không mở được phòng: ${e.message}`);}
    renderRoom();
  }
  async function closeRoom(){const r=room;room=null;roomCode=null;try{localStorage.removeItem(ROOM_KEY);}catch{}armPickTimer();showPickClock();await Promise.resolve(r?.close()).catch(()=>{});renderRoom();}
  async function showRoomLinks(){
    if(!window.DuckRoom?.available()){showSkills();return;}
    if(!room)await openRoom();
    if(!room){showSkills();return;}
    skillsAfterRoom=true;renderRoom();open('room-dialog');
  }
  async function copyText(text){try{await navigator.clipboard.writeText(text);toast('Đã sao chép.');}catch{toast('Không sao chép được: bôi đen rồi bấm Ctrl+C.');}}
  function renderRoom(){
    const button=$('room-open');if(button)button.textContent=room?`📡 Phòng ${roomCode}`:'📡 Mở phòng';
    const box=$('room-content');if(!box||!window.DuckRoom)return;const f=document.createDocumentFragment();
    if(!room){
      f.append(node('p','muted',DuckRoom.online()?'Mở phòng để mỗi người tự chọn vịt khi tới lượt và xem trận ngay trên máy mình, không cần share màn hình.':'Chưa có cấu hình Firebase nên phòng chỉ chạy giữa các tab của trình duyệt này (dùng để thử).'));
      const b=node('button','button primary full','📡 Mở phòng');b.id='room-start';b.onclick=()=>openRoom();f.append(b);
    }else{
      const players=current?.session.players||[];
      f.append(node('p','muted',`Mã phòng ${roomCode}. Gửi mỗi người đúng link có tên họ: tới lượt thì họ tự chọn vịt, khi bạn bấm Xuất phát thì máy ai nấy cùng chạy trận. Bạn vẫn chọn hộ được người vắng mặt.`));
      const list=node('ul','room-links');
      for(const p of players){const li=node('li'),url=DuckRoom.link(roomCode,p.name),copy=node('button','button outline','Sao chép');copy.onclick=()=>copyText(url);li.append(node('strong','',p.name),node('code','',url),copy);list.append(li);}
      const all=node('button','button primary full','📋 Sao chép tất cả link');all.id='room-copy-all';all.onclick=()=>copyText(players.map(p=>`${p.name}: ${DuckRoom.link(roomCode,p.name)}`).join('\n'));
      const end=node('button','text-button','Đóng phòng');end.id='room-close-room';end.onclick=()=>closeRoom();f.append(list,all,end);
    }
    box.replaceChildren(f);
  }
  // A player page on another build than the host's: an older one reloads once (a new URL fetches index.html afresh);
  // otherwise it says who should reload. True when the page is going away.
  const STALE_PAGE='Máy bạn chưa tải được bản mới của game: bấm Ctrl+F5 (điện thoại: tải lại trang).';
  function buildMismatch(build){
    if(newerBuild(build)){let tried=null;try{tried=sessionStorage.getItem('vit-dua-reload');}catch{}
      if(tried!==build){try{sessionStorage.setItem('vit-dua-reload',build);}catch{}const u=new URL(location.href);u.searchParams.set('v',build);location.replace(u.href);return true;}}
    if(!buildWarned){buildWarned=true;toast(newerBuild(build)?STALE_PAGE:'Máy chủ phòng đang chạy bản cũ: nhờ chủ phòng bấm Ctrl+F5 giữa hai vòng.',12000);}
    return false;
  }
  function warnNewBuild(){if(buildWarned)return;buildWarned=true;toast('Có bản mới của game: bấm Ctrl+F5 giữa hai vòng để mọi máy chạy cùng bản.',12000);}
  // The host: is index.html on the site newer than this page? (Not on a local server.)
  function checkBuild(){
    if(!/^https?:$/.test(location.protocol)||['localhost','127.0.0.1'].includes(location.hostname))return;
    fetch(`index.html?check=${Date.now()}`,{cache:'no-store'}).then(r=>r.ok?r.text():'').then(html=>{if(newerBuild(/app\.js\?v=([\w.-]+)/.exec(html)?.[1]))warnNewBuild();}).catch(()=>{});
  }
  function renderViewer(){
    const pill=$('viewer-pill');if(!pill)return;pill.hidden=false;
    const me=current?.session.players.find(p=>p.id===meId),turn=!!current&&current.stage==='picking'&&!current.active&&!!meId&&queue().nextPlayerId===meId;
    pill.textContent=!current?`📡 Phòng ${viewerCode} · đang chờ máy chủ phòng…`:`📡 Phòng ${viewerCode} · ${me?`Bạn là ${me.name}`:`Không thấy tên “${viewerName}” trong phòng, bạn chỉ xem`}${turn?' · 👉 ĐẾN LƯỢT BẠN CHỌN VỊT!':''}`;
    pill.classList.toggle('my-turn',turn);
  }
  async function joinRoom(){
    document.body.classList.add('viewer');renderViewer();
    try{room=await DuckRoom.join(viewerCode,{onState:viewerState});}catch(e){$('viewer-pill').textContent=`📡 Không vào được phòng ${viewerCode}: ${e.message}`;}
  }
  function viewerState(state){
    if(state&&typeof state.fx==='boolean'&&state.fx!==slowFx){slowFx=state.fx;setSlowFx();} // the host's effect speed keeps every race clock together
    if(!state){if(!current?.active){$('viewer-pill').hidden=false;$('viewer-pill').textContent=`📡 Phòng ${viewerCode} chưa mở hoặc đã đóng.`;}return;}
    if(state.build!==undefined&&state.build!==BUILD&&!current?.active&&buildMismatch(state.build))return;
    if(current?.active){latestState=state;const a=state.active;if(a&&a.id===current.active.id)current.active.pausedMs=Number(a.pausedMs)||0;if(a&&a.id===current.active.id&&a.lineup?.casts&&lineupSig(a.lineup)!==lineupSig(hostLineup?.id===a.id?hostLineup.lineup:null))viewerCasts(a.lineup);if(a&&a.id===current.active.id&&a.paused!==(phase==='paused')&&['running','paused'].includes(phase))pause();return;}
    let session;try{session=T.validateSession(state.session);}catch{return;}
    meId=session.players.find(p=>DuckRoom.sameName(p.name,viewerName))?.id||null;pickDeadline=Number(state.pickDeadline)||0;const was=current?.stage;
    const replays=Array.isArray(state.raceReplays)?state.raceReplays.filter(r=>r&&engineFor(r.engine)):[];
    current={seasonId:null,session,type:state.type,stage:state.stage,picks:{...state.picks},active:null,raceReplays:replays,...(state.stars?.length?{stars:[...state.stars]}:{}),...(state.lineup?{lineup:state.lineup}:{}),...(state.rule?{rule:state.rule}:{})};
    const a=state.active;
    if(a&&a.id!==viewerRaceId){
      viewerRaceId=a.id;const lead=(a.startAt-room.now())/1000;
      if(lead>-1.5){startViewerRace(a,lead);return;}
      toast('Trận này đã bắt đầu trước khi bạn vào, đợi vòng sau nhé.');
    }
    // Follow the host: their next pick round closes this page's result; their day summary opens here too.
    if(state.stage==='picking')close('result-dialog');
    render();
    // Once per pick round this page tells the host its player is here (seconds before any duck is dealt, so a slow line
    // still makes it): if the last duck is dealt to them, they steer it.
    const roundKey=meId&&state.stage==='picking'&&!a?`${session.id}|${session.rounds.length}|${session.tiebreaks.length}|${state.type}`:null;
    if(roundKey&&roundKey!==hereSent&&(current.picks[meId]===undefined||lastDealt()===meId)){hereSent=roundKey;Promise.resolve(room.send({kind:'here',player:meId,build:BUILD})).catch(e=>toast(e.message));}
    const dealtKey=roundKey&&lastDealt()===meId?`${roundKey}|${JSON.stringify(current.picks)}`:null;
    if(dealtKey&&dealtKey!==dealtShown){dealtShown=dealtKey;toast('Vịt còn lại là của bạn, khỏi chọn!',2500);}
    // This page recorded the round from its own race; the host's record decides (a key that reached the host late).
    const hostRound=shownRound&&[...session.rounds,...session.tiebreaks].find(r=>r.id===shownRound.id);
    if(hostRound&&state.stage==='result'&&recordKey(hostRound)!==shownRound.key){shownRound={...shownRound,key:recordKey(hostRound)};showRound(hostRound,shownRound.type,false);toast('Kết quả đã cập nhật theo máy chủ phòng.');}
    if(state.stage==='complete'&&was!=='complete')showFinal();
  }
  function startViewerRace(a,lead){
    const E=engineFor(a.engine);if(!E){toast(STALE_PAGE,12000);render();return;} // a newer build's engine: this page missed its reload
    try{race=E.createRace(participants().map((_,i)=>A.name(i)),current.session.duration,a.seed,a.lineup);}catch(e){toast(e.message);render();return;}
    delete $('river').dataset.ended;stop();current.active={id:a.id,seed:a.seed,elapsed:0,countdownLeft:Math.max(.05,Math.min(COUNTDOWN+introOf(race),lead)),engine:a.engine,lineup:a.lineup,startAt:a.startAt,pausedMs:Number(a.pausedMs)||0};beginRace();
  }
  // The whole record (order, points, stars, twist), not just the order: any difference means the host's table is shown.
  let shownRound=null;const recordKey=record=>JSON.stringify([record.twist||null,record.place??null,record.jar??null,record.entries]);
  function viewerFinish(){
    stop();const type=current.type,a=current.active;$('river').dataset.ended=lineupSig(a.lineup); // what this page's race held at its end (QA checks it against the host's)
    const input=roundInput(a,type);
    let record=null;try{current.session=type==='tie'?T.recordTiebreak(current.session,input):T.recordRound(current.session,input);record=(type==='tie'?current.session.tiebreaks:current.session.rounds).at(-1);}catch{}
    current.raceReplays=[...(current.raceReplays||[]).filter(r=>r.id!==a.id),{id:a.id,seed:a.seed,engine:a.engine,...(a.lineup?{lineup:a.lineup}:{})}];
    endAmbience();
    finishTalk(race.results);
    current.active=null;current.stage='result';clearRace();sfx('cheer');
    if(record){shownRound={id:record.id,type,key:recordKey(record)};showRound(record,type,false);}
    // Then the host's word: a snapshot that came in during the last moments may already hold its record of this round,
    // which replaces this page's own. One from during the race (a pause) is older: wait for the host's next one.
    const s=latestState;latestState=null;if(s&&s.active?.id!==a.id)viewerState(s);else render();
  }
  function restoreCurrent(){
    clearRace();if(!current)return;selected=participants()[0]?.id;
    if(current.active){race=(engineFor(current.active.engine)||DuckRaceEngine).createRace(participants().map((_,i)=>A.name(i)),current.session.duration,current.active.seed,current.active.lineup);phase='paused';sprintAnnounced=false;leadersKey='';render();makeTrack();$('timer').textContent=clock(race.duration-current.active.elapsed);$('arena-title').textContent='Cuộc đua đang chờ bạn';$('race-overlay').hidden=false;$('overlay-number').textContent='Ⅱ';$('overlay-text').textContent='Đã khôi phục. Tiếp tục cùng cuộc đua.';$('resume-overlay').hidden=false;$('race-status').textContent=current.active.engine?'Đã giữ nguyên thiên phú, skill, rune và diễn biến; chưa cộng điểm lượt này.':'Trận đang dở dùng luật cũ; trận tiếp theo sẽ có thiên phú, skill và rune.';$('sprint-label').textContent='ĐANG TẠM DỪNG';}
    else render();
  }
  function showSessions(){
    if(current?.active)return;const fragment=document.createDocumentFragment();
    const addDay=e=>{const b=node('button','session-card'),text=node('span');b.dataset.sessionId=e.session.id;text.append(node('strong','',`Ngày ${dateLabel(e.session.date)}`),node('small','',`${e.session.players.length} người · ${e.session.rounds.length}/${e.session.roundLimit} vòng${e.active?' · đang tạm dừng':''}`));b.append(text,node('span','',T.coffeeStatus(e.session).status==='resolved'?'Đã chốt ✓':'Tiếp tục →'));b.onclick=()=>{current=e;store.currentId=e.session.id;store.currentSeasonId=e.seasonId;save();close('sessions-dialog');restoreCurrent();};fragment.append(b);};
    for(const season of [...store.seasons].reverse()){const h=node('div','season-archive-title'),title=node('strong','',`${season.name} · ${season.closedAt?'Đã kết thúc':'Đang diễn ra'}`),fund=node('button','button outline','Xem quỹ ↗');fund.dataset.seasonFundId=season.id;fund.onclick=()=>{close('sessions-dialog');showFund(season.id);};h.append(title,fund);fragment.append(h);store.sessions.filter(e=>e.seasonId===season.id).slice().reverse().forEach(addDay);}
    const legacy=store.sessions.filter(e=>!e.seasonId);if(legacy.length){fragment.append(node('h3','season-archive-title','Trước mùa giải · giữ luật cũ, không tính tiền hồi tố'));[...legacy].reverse().forEach(addDay);}
    if(!store.sessions.length)fragment.append(node('p','empty','Chưa có mùa giải nào.'));$('sessions-list').replaceChildren(fragment);open('sessions-dialog');
  }

  $('setup-form').addEventListener('submit',create);$('new-game').onclick=()=>openSetup('season');$('new-day').onclick=()=>openSetup('day');$('setup-close').onclick=()=>close('setup-dialog');$('setup-dialog').addEventListener('cancel',e=>{if(!current)e.preventDefault();});
  $('sample-names').onclick=()=>{$('setup-names').value='Phú\nHiếu\nAn\nBình\nChi\nDũng\nHà';};
  $('random-picks').onclick=randomPicks;$('undo-last-pick').onclick=undoPick;$('star-toggle').onclick=()=>{if(!current||current.active||current.stage!=='picking'||$('star-toggle').hidden||$('star-toggle').disabled)return;const dealt=lastDealt();if(!dealt){starArmed=!starArmed;render();return;}const on=!starsOf().includes(dealt);if(!viewer){setStar(dealt,on);return;}Promise.resolve(room?.send({kind:'star',player:meId,on,build:BUILD})).then(()=>toast(on?'Đã gửi: bật sao lượt này…':'Đã gửi: tắt sao…',2000)).catch(e=>toast(e.message));};$('start').onclick=start;$('pause').onclick=pause;$('resume-overlay').onclick=pause;$('next').onclick=next;
  $('season-fund').onclick=()=>showFund();$('fund-close').onclick=()=>close('fund-dialog');$('export-fund').onclick=exportFund;$('close-season').onclick=requestCloseSeason;$('close-season-close').onclick=()=>close('close-season-dialog');$('confirm-close-season').onclick=confirmCloseSeason;
  $('room-open').onclick=()=>{renderRoom();open('room-dialog');};$('room-close').onclick=()=>{close('room-dialog');if(skillsAfterRoom){skillsAfterRoom=false;showSkills();}};
  $('open-skills').onclick=showSkills;$('open-skills-inline').onclick=showSkills;$('skills-close').onclick=()=>close('skills-dialog');
  $('cancel-season').onclick=requestCancelSeason;$('cancel-season-close').onclick=()=>close('cancel-season-dialog');$('confirm-cancel-season').onclick=confirmCancelSeason;
  $('cast').onclick=viewerCast;$('dodge-up').onclick=e=>{e.currentTarget.blur();viewerDodge('up');};$('dodge-down').onclick=e=>{e.currentTarget.blur();viewerDodge('down');};$('dodge-left').onclick=e=>{e.currentTarget.blur();viewerDodge('left');};$('dodge-right').onclick=e=>{e.currentTarget.blur();viewerDodge('right');};$('result-close').onclick=()=>close('result-dialog');$('result-next').onclick=()=>dialogAction();$('export').onclick=exportCsv;$('saved-games').onclick=showSessions;$('sessions-close').onclick=()=>close('sessions-dialog');
  $('final-summary').onclick=()=>{if(outcome().status==='tie'){if(current.stage==='picking'&&current.type==='tie'){toast('Chọn vịt cho nhóm đồng điểm ở bên dưới.');return;}next();}else{current.stage='complete';save();render();showFinal();}};
  $('slow-fx').onclick=()=>{slowFx=!slowFx;try{localStorage.setItem(SLOW_FX_KEY,slowFx?'1':'0');}catch{}setSlowFx();publishRoom();};
  $('sound').onclick=()=>{sound=!sound;try{localStorage.setItem(SOUND_KEY,sound?'1':'0');}catch{}if(!sound){endAmbience();cancelSfx();window.speechSynthesis?.cancel?.();}setSound();activateAudio();tone(700);};
  $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.body.requestFullscreen)await document.body.requestFullscreen();else toast('Dùng phím F11 để mở toàn màn hình.');}catch{toast('Dùng phím F11 để mở toàn màn hình.');}};
  document.addEventListener('keydown',e=>{if(!viewer||$('cast').hidden||gameOpen()||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,textarea,select,a,button:not(.cast-target):not(#cast):not(.dodge-key)')||document.querySelector('dialog[open]'))return;
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)viewerCast();return;}const step=raceKeys().length===4?0:{ArrowLeft:-1,ArrowRight:1}[e.key];if(step&&!$('cast-targets').hidden){e.preventDefault();aimStep(step);}});
  document.addEventListener('keydown',e=>{if(!viewer||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.key.toLowerCase()!=='g'||!marketOpen()||e.target.closest('input,textarea,select')||document.querySelector('dialog[open]'))return;e.preventDefault();viewerGift();});
  // chaos-v11: while a mini game is open, its keys (arrows, SPACE, 1–3) are the game's.
  document.addEventListener('keydown',e=>{if(!viewer||e.ctrlKey||e.altKey||e.metaKey||!gameOpen()||e.target.closest('input,textarea,select')||document.querySelector('dialog[open]'))return;if(gameCtl.key(e,current.active.elapsed-gameCtl.q.at)||ARROW_KEY[e.key]||e.code==='Space')e.preventDefault();});
  document.addEventListener('keyup',e=>{if(!viewer||!gameCtl||!current?.active)return;if(gameCtl.keyup(e,current.active.elapsed-gameCtl.q.at)||gameOpen()&&e.code==='Space')e.preventDefault();});
  // Race room (chaos-v4): ↑ jumps, ↓ dives over the next obstacle (chaos-v11: ← brakes, → dashes).
  document.addEventListener('keydown',e=>{if(!viewer||e.repeat||e.ctrlKey||e.altKey||e.metaKey||!['1','2','3'].includes(e.key)||$('quiz-card')?.hidden!==false||gameOpen()||e.target.closest('input,textarea,select')||document.querySelector('dialog[open]'))return;e.preventDefault();answerQuiz(Number(e.key)-1);});
  document.addEventListener('keydown',e=>{if(!viewer||e.repeat||e.ctrlKey||e.altKey||e.metaKey||$('dodge-pad').hidden||gameOpen()||!raceKeys().includes(ARROW_KEY[e.key])||e.target.closest('input,textarea,select')||document.querySelector('dialog[open]'))return;e.preventDefault();viewerDodge(ARROW_KEY[e.key]);});
  document.addEventListener('keydown',e=>{if(e.code!=='Space'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,textarea,button,a,select')||document.querySelector('dialog[open]')||viewer)return;e.preventDefault();if(current?.active)pause();else if(current?.stage==='picking')start();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&current?.active)save();});window.addEventListener('pagehide',()=>{if(current)save();});
  new ResizeObserver(measure).observe($('river'));
  setInterval(showPickClock,250);document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',armPickTimer));
  window.speechSynthesis?.getVoices?.(); // Chrome loads its voice list lazily: ask early so the first comment finds it
  if(viewer){setSound();setSlowFx();joinRoom();}
  else{load();setSound();setSlowFx();if(current){restoreCurrent();$('restore-notice').textContent=current.active?'Đã khôi phục lượt đang đua ở trạng thái tạm dừng. Bấm Tiếp tục; lựa chọn và mô phỏng được giữ nguyên.':isLegacy()?'Dữ liệu trước mùa giải được giữ nguyên trong Lịch sử; không tính tiền hồi tố. Bấm Mùa mới để bắt đầu quỹ.':'Đã khôi phục mùa giải, điểm và quỹ. Mùa chỉ kết thúc khi bạn bấm Chốt mùa.';$('restore-notice').hidden=false;}else openSetup('season');
    const savedRoom=(()=>{try{return localStorage.getItem(ROOM_KEY);}catch{return null;}})();if(savedRoom&&window.DuckRoom?.validCode(savedRoom))openRoom(savedRoom);}
})();
