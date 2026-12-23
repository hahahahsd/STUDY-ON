const $=(s,p=document)=>p.querySelector(s);
const $$=(s,p=document)=>[...p.querySelectorAll(s)];
const key='studyon-data-v1';
const staticHosting=location.hostname.endsWith('github.io');
const defaultData={
  profile:{id:'student-local',name:'학생',level:1},
  tasks:[],
  subjects:[],
  posts:[],
  plans:[],
  exams:[],
  sessions:[]
};
const resetKey='studyon-reset-v2';
function load(){
  if(!localStorage.getItem(resetKey)){
    localStorage.removeItem(key);
    localStorage.setItem(resetKey,'done');
  }
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(!saved)return structuredClone(defaultData);
    const merged={...structuredClone(defaultData),...saved};
    merged.profile={...defaultData.profile,...(saved.profile||{})};
    return merged;
  }
  catch{return structuredClone(defaultData)}
}
let data=load();
let route='dashboard';
let communityFilter='전체';
let timerSeconds=25*60,timerRunning=false,timerId=null,timerMode='pomodoro';
let pendingDeletePostId=null;
function save(){localStorage.setItem(key,JSON.stringify(data))}
async function syncServerPosts(){
  if(staticHosting)return;
  try{
    const [postResult,meResult]=await Promise.all([fetch('/api/posts'),fetch('/api/me')]);
    if(postResult.ok&&meResult.ok){
      const postData=await postResult.json();
      const meData=await meResult.json();
      data.posts=postData.posts||[];
      if(meData.user){
        data.profile={...data.profile,id:meData.user.id,name:meData.user.nickname};
        $('#side-name').textContent=data.profile.name;
        $('#side-avatar').textContent=data.profile.name.slice(0,1);
      }
      save();
    }
  }catch(error){
    console.warn('Server sync unavailable:',error);
  }
}
function icon(name){return `<i data-lucide="${name}"></i>`}
function refreshIcons(){if(window.lucide)lucide.createIcons()}
function escapeHtml(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(message,type=''){const r=$('#toast-region'),el=document.createElement('div');el.className=`toast ${type}`;el.textContent=message;r.append(el);setTimeout(()=>el.remove(),3000)}
function heading(title,sub='',date=''){return `<div class="page-heading"><div><p class="date-label">${date}</p><h1>${title}</h1><p>${sub}</p></div></div>`}
function render(){
  const content=$('#page-content');
  if(route==='dashboard')content.innerHTML=dashboard();
  if(route==='planner')content.innerHTML=planner();
  if(route==='subjects')content.innerHTML=subjects();
  if(route==='timer')content.innerHTML=timerPage();
  if(route==='exams')content.innerHTML=exams();
  if(route==='stats')content.innerHTML=stats();
  if(route==='community')content.innerHTML=community();
  if(route==='mypage')content.innerHTML=mypage();
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.route===route));
  $$('#page-content [data-community-filter]').forEach(button=>{
    button.onclick=()=>{
      communityFilter=button.dataset.communityFilter;
      render();
    };
  });
  refreshIcons();
}
function dashboard(){
  const completed=data.tasks.filter(t=>t.done).length;
  const percent=data.tasks.length?Math.round(completed/data.tasks.length*100):0;
  const todayLabel=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(new Date());
  return `${heading('오늘의 학습','학습 계획과 목표를 한눈에 확인하세요',todayLabel)}
  <div class="stats-row">
    ${statCard('clock-3','0분','오늘 공부 시간')}${statCard('circle-check-big','0일','연속 학습')}${statCard('target',`${percent}%`,'목표 달성률')}${statCard('flame','0 XP','이번 주 경험치')}
  </div>
  <div class="dashboard-grid" style="margin-top:18px">
    <section class="card today-card"><div class="card-head"><h2>오늘의 목표</h2><button class="text-button" data-route="planner">전체 보기</button></div>
      <div class="progress-ring-wrap" style="margin-top:16px"><div class="progress-ring" style="--value:${percent}%"><div class="ring-copy"><strong>${percent}%</strong><span>달성</span></div></div>
      <div class="goal-copy"><h3>오늘의 목표를 시작해 보세요</h3><p>오늘 계획한 학습 시간과 할 일을 확인하고,<br>작은 기록을 쌓아보세요.</p><div class="goal-metrics"><div><strong>0분</strong><span>목표 시간</span></div><div><strong>0분</strong><span>현재 시간</span></div></div></div></div>
    </section>
    <section class="card focus-card"><div class="card-head"><h2>집중 세션</h2><button class="text-button" data-route="timer">타이머 열기</button></div><div class="focus-time" id="focus-preview">${formatTime(timerSeconds)}</div><div class="focus-meta">사용자가 설정한 시간으로 집중할 수 있습니다</div><div class="focus-subject"><span class="subject-dot"></span><div><strong>학습 준비</strong><span>타이머를 설정해 시작하세요</span></div>${icon('chevron-right')}</div><button class="focus-button" data-action="start-focus">집중 시작하기</button></section>
    <section class="card week-card"><div class="card-head"><h2>이번 주 공부 시간</h2><button class="text-button" data-route="stats">자세히</button></div><div class="week-chart">${['월','화','수','목','금','토','일'].map((day,i)=>`<div class="chart-bar-wrap ${i===4?'active':''}"><div class="chart-bar" style="height:3%"></div><span>${day}</span></div>`).join('')}</div></section>
  </div>
  <section class="card tasks-card"><div class="card-head"><h2>오늘의 할 일</h2><button class="text-button" data-action="add-task">할 일 추가</button></div><div class="task-list">${data.tasks.map(taskRow).join('')}</div></section>
  <section class="card community-card"><div class="card-head"><h2>인기 질문</h2><button class="text-button" data-route="community">게시판 보기</button></div>${data.posts.length?data.posts.slice(0,3).map(postRow).join(''):'<p style="color:var(--muted);font-size:11px;margin:14px 0 2px">아직 등록된 질문이 없습니다.</p>'}</section>`;
}
function statCard(iconName,value,label){return `<article class="card stat-card"><div class="stat-icon">${icon(iconName)}</div><strong>${value}</strong><span>${label}</span></article>`}
function taskRow(t){return `<div class="task-row ${t.done?'done':''}" data-task="${t.id}"><button class="task-check" data-task-toggle="${t.id}" aria-label="할 일 완료">${t.done?'✓':''}</button><div class="task-copy"><span class="task-title">${escapeHtml(t.title)}</span><span class="task-subject">${escapeHtml(t.subject)}</span></div><span class="task-time">${escapeHtml(t.time)}</span></div>`}
function postRow(p){return `<article class="post-row clickable" data-post="${p.id}"><div><span class="post-category">${escapeHtml(p.category)}${p.solved?' · 해결됨':''}</span><h3>${escapeHtml(p.title)}</h3><span class="post-meta">${escapeHtml(p.author)} · 조회 ${p.views}</span></div><div class="post-reactions"><span>${icon('heart')} ${p.likes}</span><span>${icon('message-circle')} ${p.comments}</span></div></article>`}
function planner(){
  const days=['월','화','수','목','금','토','일'];let ds='';
  for(let i=1;i<=35;i++){let d=i>3&&i<34?i-3:'';ds+=`<button class="${d===4?'today':''}" ${d?`data-planner-date="${d}"`:''}>${d}</button>`}
  const today=new Date();
  const monthLabel=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long'}).format(today);
  const dateLabel=new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long'}).format(today);
  return `${heading('학습 플래너','오늘의 공부 계획과 시간을 정리하세요',monthLabel)}
  <div class="planner-grid"><aside class="card calendar-card"><div class="calendar-title"><span>${monthLabel}</span><span>›</span></div><div class="calendar-weekdays">${days.map(d=>`<span>${d}</span>`).join('')}</div><div class="calendar-days">${ds}</div></aside>
  <section class="card planner-card"><div class="card-head"><h2>${dateLabel} 일정</h2><button class="primary-button" data-action="add-plan">${icon('plus')} 계획 추가</button></div><div class="timeline">
  ${data.plans.length?data.plans.map(p=>timeline(p.time,p.subject,p.title)).join(''):'<p style="color:var(--muted);font-size:11px;margin:20px 0">등록된 공부 계획이 없습니다.</p>'}
  </div></section></div>`;
}
function timeline(t,s,e){return `<div class="timeline-row"><span class="timeline-time">${t}</span><span class="timeline-dot"></span><div class="timeline-event"><strong>${e}</strong><span>${s}</span></div></div>`}
function subjects(){return `${heading('과목 관리','과목별 진도와 학습 자료를 관리하세요')}
  <div class="toolbar"><div></div><button class="primary-button" data-action="add-subject">${icon('plus')} 과목 추가</button></div>
  <div class="subject-grid">${data.subjects.map(s=>`<article class="card subject-card"><div class="subject-card-top"><div class="subject-badge">${icon(s.icon)}</div><button class="icon-button" data-action="subject-menu">${icon('ellipsis')}</button></div><h3>${escapeHtml(s.name)}</h3><p>${escapeHtml(s.items)}</p><div class="mini-progress"><span style="width:${s.progress}%"></span></div></article>`).join('')}</div>`}
function timerPage(){return `${heading('학습 타이머','집중 시간과 휴식 시간을 직접 설정하세요')}
  <section class="card timer-card"><div class="timer-tabs"><button class="timer-tab active" data-timer-mode="pomodoro">타이머</button><button class="timer-tab" data-timer-mode="stopwatch">스톱워치</button></div>
  <div class="custom-time" id="custom-time"><label for="timer-minutes">집중 시간</label><div><input id="timer-minutes" type="number" min="1" max="180" value="${Math.max(1,Math.floor(timerSeconds/60))}"><span>분</span><button type="button" class="secondary-button" id="timer-apply">시간 적용</button></div></div>
  <div class="big-timer" id="big-timer">${formatTime(timerSeconds)}</div><div class="timer-status" id="timer-status">${timerRunning?'집중 중':'타이머를 설정한 뒤 시작하세요'}</div><div class="timer-controls"><button class="primary-button" id="timer-toggle">${icon(timerRunning?'pause':'play')} ${timerRunning?'일시정지':'시작하기'}</button><button class="secondary-button" id="timer-reset">${icon('rotate-ccw')} 초기화</button></div></section>`}
function formatTime(v){return `${String(Math.floor(v/60)).padStart(2,'0')}:${String(v%60).padStart(2,'0')}`}
function exams(){return `${heading('시험 및 수행평가','다가오는 일정과 준비 상태를 관리하세요')}
  <div class="toolbar"><div></div><button class="primary-button" data-action="add-exam">${icon('plus')} 일정 추가</button></div><div class="subject-grid">${data.exams.map(e=>`<article class="card subject-card"><div class="subject-card-top"><div class="subject-badge">${icon('clipboard-check')}</div><b>D-${e.dday}</b></div><h3>${escapeHtml(e.name)}</h3><p>${escapeHtml(e.subject)} · ${escapeHtml(e.date)}</p></article>`).join('')}</div>`}
function stats(){return `${heading('학습 통계','최근 학습 패턴과 목표 달성을 확인하세요')}
  <div class="stats-row">${statCard('clock-3','0분','이번 주 총 학습')}${statCard('calendar-check','0일','학습한 날짜')}${statCard('trending-up','0%','전주 대비 성장')}${statCard('award','0개','달성한 목표')}</div><section class="card week-card" style="margin-top:18px"><div class="card-head"><h2>과목별 공부 시간</h2><span style="font-size:10px;color:var(--muted)">최근 7일</span></div><div class="week-chart">${['수학','영어','국어','과학','사회','기타','복습'].map(day=>`<div class="chart-bar-wrap"><div class="chart-bar" style="height:3%"></div><span>${day}</span></div>`).join('')}</div></section>`}
function community(){
  let posts=data.posts;
  if(communityFilter==='답변 필요'){
    posts=data.posts.filter(p=>!p.solved);
  }else if(communityFilter==='최신'){
    posts=[...data.posts].sort((a,b)=>b.id-a.id);
  }else if(communityFilter==='인기'){
    posts=[...data.posts].sort((a,b)=>(b.likes+b.comments)-(a.likes+a.comments));
  }else if(communityFilter!== '전체'){
    posts=data.posts.filter(p=>p.category===communityFilter);
  }
  return `${heading('질문 게시판','서로의 공부 경험과 고민을 나누세요')}
  <div class="toolbar"><div class="filter-tabs">${['전체','최신','인기','답변 필요'].map(f=>`<button class="filter-tab ${communityFilter===f?'active':''}" data-community-filter="${f}">${f}</button>`).join('')}</div><button class="primary-button" data-action="write-post">${icon('pen-line')} 질문 작성</button></div>
  <div class="community-layout"><section class="card community-posts">${posts.length?posts.map(postRow).join(''):'<p style="color:var(--muted);font-size:11px;padding:20px 0">아직 게시글이 없습니다.</p>'}</section><aside class="card side-card"><h3>카테고리</h3><div class="category-list">${['전체','수학','영어','국어','진로','성적','학교생활'].map(c=>`<button class="category-button ${communityFilter===c?'active':''}" data-community-filter="${c}"><span>${c}</span><span>›</span></button>`).join('')}</div></aside></div>`;
}
function mypage(){return `${heading('마이페이지','학습 기록과 커뮤니티 활동을 함께 확인하세요')}
  <div class="dashboard-grid"><section class="card today-card"><div class="card-head"><h2>나의 학습 요약</h2></div><div class="progress-ring-wrap" style="margin-top:16px"><div class="progress-ring" style="--value:0%"><div class="ring-copy"><strong>0%</strong><span>목표</span></div></div><div class="goal-copy"><h3>${escapeHtml(data.profile.name)}님의 학습 기록</h3><p>이번 달 누적 학습 0분<br>평균 집중 시간 0분</p></div></div></section><section class="card side-card"><h3>커뮤니티 활동</h3><div class="category-list"><button class="category-button">내가 작성한 글 <span>${data.posts.length}</span></button><button class="category-button">내가 작성한 댓글 <span>0</span></button><button class="category-button">북마크한 글 <span>${data.posts.filter(p=>p.bookmarked).length}</span></button></div></section></div>`}

function openDialog(title,body,footer=''){
  $('#dialog-content').innerHTML=`<div class="dialog-head"><h2>${title}</h2><button class="icon-button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></div><div class="dialog-body">${body}${footer}</div>`;
  $('#app-dialog').showModal();refreshIcons();
}
function closeDialog(){$('#app-dialog').close()}
function openAuthDialog(){
  openDialog('STUDY:ON 로그인',`<form id="auth-form" class="form-grid">
    <div class="field full"><label>닉네임</label><input name="nickname" required minlength="2" maxlength="20" autocomplete="username"></div>
    <div class="field full"><label>비밀번호</label><input name="password" type="password" required minlength="8" autocomplete="current-password"></div>
    <div class="dialog-actions">
      <button type="button" class="secondary-button" data-action="auth-register">회원가입</button>
      <button type="submit" class="primary-button">로그인</button>
    </div>
  </form>`);
  $('#auth-form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:f.get('nickname'),password:f.get('password')})});
    const result=await response.json();
    if(!response.ok){toast(result.error||'로그인에 실패했습니다.','error');return;}
    data.profile={...data.profile,id:result.user.id,name:result.user.nickname};
    $('#side-name').textContent=data.profile.name;
    $('#side-avatar').textContent=data.profile.name.slice(0,1);
    save();closeDialog();await syncServerPosts();render();toast('로그인되었습니다.');
  });
}
function openAuthRegisterDialog(){
  openDialog('STUDY:ON 회원가입',`<form id="register-form" class="form-grid">
    <div class="field full"><label>닉네임</label><input name="nickname" required minlength="2" maxlength="20" autocomplete="username" placeholder="2~20자"></div>
    <div class="field full"><label>비밀번호</label><input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="8자 이상"></div>
    <div class="dialog-actions"><button type="button" class="secondary-button" data-action="open-auth">로그인</button><button type="submit" class="primary-button">회원가입</button></div>
  </form>`);
  $('#register-form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:f.get('nickname'),password:f.get('password')})});
    const result=await response.json();
    if(!response.ok){toast(result.error||'회원가입에 실패했습니다.','error');return;}
    data.profile={...data.profile,id:result.user.id,name:result.user.nickname};
    $('#side-name').textContent=data.profile.name;
    $('#side-avatar').textContent=data.profile.name.slice(0,1);
    save();closeDialog();await syncServerPosts();render();toast('회원가입 및 로그인이 완료되었습니다.');
  });
}
function writePostDialog(){
  openDialog('질문 작성',`<form id="post-form" class="form-grid">
    <div class="field"><label>카테고리</label><select name="category"><option>수학</option><option>영어</option><option>국어</option><option>성적</option><option>진로</option><option>학교생활</option></select></div>
    <div class="field"><label>표시 이름</label><select name="author"><option>익명</option><option>${escapeHtml(data.profile.name)}</option></select></div>
    <div class="field full"><label>제목</label><input name="title" required placeholder="구체적인 질문 제목을 입력하세요"></div>
    <div class="field full"><label>질문 내용</label><textarea name="body" required placeholder="어떤 상황에서 막혔는지, 이미 시도한 방법은 무엇인지 자세히 작성해 주세요."></textarea></div>
    <div class="field full"><label>태그</label><input name="tags" placeholder="예: 미적분, 시험, 내신"></div>
    <div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">취소</button><button type="submit" class="primary-button">등록하기</button></div>
  </form>`);
  $('#post-form').addEventListener('submit',e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    const payload={category:f.get('category'),title:f.get('title'),body:f.get('body'),tags:f.get('tags').split(',').map(x=>x.trim()).filter(Boolean)};
    if(staticHosting){
      data.posts.unshift({id:Date.now(),...payload,author:f.get('author'),authorId:f.get('author')==='익명'?null:data.profile.id,likes:0,comments:0,answers:[],views:1,solved:false,bookmarked:false});
      save();closeDialog();render();toast('질문이 이 브라우저에 저장되었습니다.');
      return;
    }
    fetch('/api/me').then(r=>r.json()).then(async me=>{
      if(!me.user){
        openAuthDialog();
        return;
      }
      const response=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();
      if(!response.ok){toast(result.error||'게시글 작성에 실패했습니다.','error');return;}
      closeDialog();
      await syncServerPosts();
      render();
      toast('질문이 게시되었습니다.');
    }).catch(()=>toast('서버에 연결할 수 없습니다.','error'));
  });
}
function taskDialog(){
  openDialog('새 할 일',`<form id="task-form" class="form-grid">
    <div class="field full"><label>할 일</label><input name="title" required placeholder="예: 수학 모의고사 오답 정리"></div>
    <div class="field"><label>과목</label><select name="subject">${data.subjects.map(s=>`<option>${escapeHtml(s.name)}</option>`).join('')}</select></div>
    <div class="field"><label>시간</label><input name="time" type="time" value="18:00"></div>
    <div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">취소</button><button type="submit" class="primary-button">추가하기</button></div>
  </form>`);
  $('#task-form').addEventListener('submit',e=>{
    e.preventDefault();const f=new FormData(e.currentTarget),time=f.get('time');
    const h=Number(time.slice(0,2));const label=`${h<12?'오전':'오후'} ${h%12||12}:${time.slice(3)}`;
    data.tasks.push({id:Date.now(),title:f.get('title'),subject:f.get('subject'),time:label,done:false});save();closeDialog();render();toast('할 일이 추가되었습니다.');
  });
}
function planDialog(){
  openDialog('학습 계획 추가',`<form id="plan-form" class="form-grid">
    <div class="field full"><label>학습 내용</label><input name="title" required placeholder="예: 수학 오답 노트 복습"></div>
    <div class="field"><label>과목</label><input name="subject" required placeholder="예: 수학"></div>
    <div class="field"><label>시작 시간</label><input name="time" type="time" value="18:00" required></div>
    <div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">취소</button><button type="submit" class="primary-button">계획 추가</button></div>
  </form>`);
  $('#plan-form').addEventListener('submit',e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    data.plans.push({id:Date.now(),title:f.get('title'),subject:f.get('subject'),time:f.get('time')});
    data.plans.sort((a,b)=>a.time.localeCompare(b.time));
    save();closeDialog();render();toast('학습 계획이 추가되었습니다.');
  });
}
function subjectDialog(){
  openDialog('과목 추가',`<form id="subject-form" class="form-grid"><div class="field full"><label>과목 이름</label><input name="name" required placeholder="예: 물리"></div><div class="field full"><label>진도율</label><input name="progress" type="number" min="0" max="100" value="0"></div><div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">취소</button><button type="submit" class="primary-button">추가하기</button></div></form>`);
  $('#subject-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);data.subjects.push({name:f.get('name'),icon:'book-open',progress:Number(f.get('progress')),items:'0개 단원'});save();closeDialog();render();toast('과목이 추가되었습니다.')});
}
function examDialog(){
  openDialog('시험 일정 추가',`<form id="exam-form" class="form-grid"><div class="field full"><label>시험 또는 과제 이름</label><input name="name" required></div><div class="field"><label>과목</label><input name="subject" required></div><div class="field"><label>날짜</label><input name="date" type="date" required></div><div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">취소</button><button type="submit" class="primary-button">추가하기</button></div></form>`);
  $('#exam-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),date=new Date(f.get('date')+'T00:00:00'),today=new Date();const dday=Math.ceil((date-today)/86400000);data.exams.push({name:f.get('name'),subject:f.get('subject'),date:f.get('date'),dday});save();closeDialog();render();toast('시험 일정이 추가되었습니다.')});
}
function postDetail(id){
  const p=data.posts.find(x=>String(x.id)===String(id));if(!p)return;
  if(!Array.isArray(p.answers))p.answers=[];
  p.views=(p.views||0)+1;
  save();
  const canDelete=p.authorId===data.profile.id || (!p.authorId&&p.author===data.profile.name);

  const answerList=p.answers.length?p.answers.map((answer,index)=>`
    <article class="answer-item ${answer.accepted?'accepted':''}">
      <div class="answer-head"><strong>${escapeHtml(answer.author)}</strong><span>${escapeHtml(answer.createdAt)}</span></div>
      <p>${escapeHtml(answer.body)}</p>
      ${answer.accepted?'<span class="accepted-label">채택된 답변</span>':`<button type="button" class="text-button answer-action" data-action="accept-answer" data-post="${p.id}" data-answer="${answer.id}">답변 채택</button>`}
    </article>`).join(''):'<p class="answer-empty">아직 등록된 답변이 없습니다. 첫 답변을 남겨보세요.</p>';

  openDialog(p.category+' 질문',`
    <div class="post-detail">
      <div style="font-size:16px;font-weight:800;margin-bottom:8px">${escapeHtml(p.title)}</div>
      <div class="post-meta" style="margin-bottom:14px">${escapeHtml(p.author)} · 조회 ${p.views}</div>
      <p style="font-size:12px;line-height:1.8">${escapeHtml(p.body)}</p>
      <div style="display:flex;gap:6px;margin:14px 0">${(p.tags||[]).map(t=>`<span class="post-category">#${escapeHtml(t)}</span>`).join('')}</div>
      <div class="dialog-actions">
        <button class="secondary-button" data-action="toggle-bookmark" data-post="${p.id}">${icon(p.bookmarked?'bookmark-check':'bookmark')} ${p.bookmarked?'북마크됨':'북마크'}</button>
        <button class="primary-button" data-action="toggle-like" data-post="${p.id}">${icon('heart')} 좋아요 ${p.likes}</button>
        ${canDelete?`<button class="danger-button" data-action="delete-post" data-post="${p.id}">${icon('trash-2')} 삭제</button>`:''}
      </div>
    </div>
    <section class="answer-section">
      <h3>답변 <span>${p.answers.length}</span></h3>
      <div class="answer-list">${answerList}</div>
      <form id="answer-form" class="answer-form">
        <label for="answer-body">답변 작성</label>
        <textarea id="answer-body" name="answer" required placeholder="질문에 도움이 되는 답변을 구체적으로 작성해 주세요."></textarea>
        <button type="submit" class="primary-button">${icon('send')} 답변 등록</button>
      </form>
    </section>`);

  $('#answer-form').addEventListener('submit',e=>{
    e.preventDefault();
    const body=new FormData(e.currentTarget).get('answer').trim();
    if(!body)return;
    if(staticHosting){
      p.answers.push({id:Date.now(),author:data.profile.name,body,createdAt:new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date()),accepted:false});
      p.comments=p.answers.length;save();closeDialog();render();toast('답변이 이 브라우저에 저장되었습니다.');
      return;
    }
    fetch('/api/me').then(r=>r.json()).then(async me=>{
      if(!me.user){openAuthDialog();return;}
      const response=await fetch(`/api/posts/${encodeURIComponent(p.id)}/answers`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body})});
      const result=await response.json();
      if(!response.ok){toast(result.error||'답변 등록에 실패했습니다.','error');return;}
      closeDialog();
      await syncServerPosts();
      render();
      toast('답변이 등록되었습니다.');
    }).catch(()=>toast('서버에 연결할 수 없습니다.','error'));
  });
}

document.addEventListener('click',e=>{
  const nav=e.target.closest('[data-route]');
  if(nav){e.preventDefault();route=nav.dataset.route;render();$('#sidebar').classList.remove('open');$('#sidebar-backdrop').classList.remove('open');window.scrollTo({top:0,behavior:'smooth'})}
  const toggle=e.target.closest('[data-task-toggle]');
  if(toggle){const t=data.tasks.find(x=>x.id===Number(toggle.dataset.taskToggle));if(t){t.done=!t.done;save();render();toast(t.done?'할 일을 완료했습니다.':'완료를 취소했습니다.')}}
  const action=e.target.closest('[data-action]');
  if(action){
    const a=action.dataset.action;
    if(a==='close-dialog')closeDialog();
    if(a==='open-auth')openAuthDialog();
    if(a==='auth-register')openAuthRegisterDialog();
    if(a==='logout'){
      fetch('/api/auth/logout',{method:'POST'}).then(()=>{
        data.profile={...defaultData.profile};
        $('#side-name').textContent=data.profile.name;
        $('#side-avatar').textContent=data.profile.name.slice(0,1);
        closeDialog();syncServerPosts();render();toast('로그아웃되었습니다.');
      });
    }
    if(a==='add-task')taskDialog();
    if(a==='add-plan')planDialog();
    if(a==='add-subject')subjectDialog();
    if(a==='add-exam')examDialog();
    if(a==='write-post')writePostDialog();
    if(a==='start-focus'){route='timer';render();startTimer()}
    if(a==='toggle-like'){const p=data.posts.find(x=>x.id===Number(action.dataset.post));if(p){p.likes++;save();closeDialog();render();toast('좋아요를 표시했습니다.')}}
    if(a==='toggle-bookmark'){const p=data.posts.find(x=>x.id===Number(action.dataset.post));if(p){p.bookmarked=!p.bookmarked;save();closeDialog();render();toast(p.bookmarked?'북마크에 저장했습니다.':'북마크를 해제했습니다.')}}
    if(a==='delete-post'){
      const postId=action.dataset.post;
      const p=data.posts.find(x=>String(x.id)===String(postId));
      if(p&&(p.authorId===data.profile.id || (!p.authorId&&p.author===data.profile.name))){
        pendingDeletePostId=postId;
        openDialog('게시글 삭제',`
          <p class="delete-confirm">이 게시글을 삭제하시겠습니까? 삭제한 게시글은 복구할 수 없습니다.</p>
          <div class="dialog-actions">
            <button type="button" class="secondary-button" data-action="cancel-delete">취소</button>
            <button type="button" class="danger-button" data-action="confirm-delete" data-post="${postId}">${icon('trash-2')} 삭제하기</button>
          </div>`);
      }
    }
    if(a==='cancel-delete'){const postId=pendingDeletePostId;if(postId)postDetail(postId);pendingDeletePostId=null;}
    if(a==='confirm-delete'){
      const postId=action.dataset.post;
      const p=data.posts.find(x=>String(x.id)===String(postId));
      if(p&&(p.authorId===data.profile.id || (!p.authorId&&p.author===data.profile.name))){
        if(staticHosting){
          data.posts=data.posts.filter(x=>String(x.id)!==String(postId));
          pendingDeletePostId=null;save();closeDialog();render();toast('게시글을 삭제했습니다.');
          return;
        }
        fetch(`/api/posts/${encodeURIComponent(postId)}`,{method:'DELETE'})
          .then(async response=>{const result=await response.json();if(!response.ok){toast(result.error||'삭제에 실패했습니다.','error');return;}pendingDeletePostId=null;closeDialog();await syncServerPosts();render();toast('게시글을 삭제했습니다.')})
          .catch(()=>toast('서버에 연결할 수 없습니다.','error'));
      }
    }
    if(a==='accept-answer'){
      const p=data.posts.find(x=>String(x.id)===String(action.dataset.post));
      const answerId=action.dataset.answer;
      if(p){
        if(staticHosting){
          p.answers.forEach(answer=>answer.accepted=String(answer.id)===String(answerId));
          p.solved=true;save();postDetail(p.id);toast('답변을 채택했습니다.');
          return;
        }
        fetch(`/api/posts/${encodeURIComponent(p.id)}/answers/${encodeURIComponent(answerId)}/accept`,{method:'POST'})
          .then(async response=>{const result=await response.json();if(!response.ok){toast(result.error||'답변 채택에 실패했습니다.','error');return;}await syncServerPosts();postDetail(p.id);toast('답변을 채택했습니다.')})
          .catch(()=>toast('서버에 연결할 수 없습니다.','error'));
      }
    }
  }
  const post=e.target.closest('[data-post]');
  if(post&&!e.target.closest('[data-action]'))postDetail(post.dataset.post);
  const cf=e.target.closest('[data-community-filter]');
  if(cf){communityFilter=cf.dataset.communityFilter;render()}
  const tm=e.target.closest('[data-timer-mode]');
  if(tm){$$('.timer-tab').forEach(b=>b.classList.toggle('active',b===tm));timerMode=tm.dataset.timerMode;timerSeconds=timerMode==='stopwatch'?0:25*60;timerRunning=false;clearInterval(timerId);if($('#custom-time'))$('#custom-time').style.display=timerMode==='stopwatch'?'none':'';if($('#big-timer'))$('#big-timer').textContent=formatTime(timerSeconds);if($('#timer-status'))$('#timer-status').textContent=timerMode==='stopwatch'?'스톱워치 준비 중':'타이머를 설정한 뒤 시작하세요'}
});

function startTimer(){timerRunning=true;clearInterval(timerId);timerId=setInterval(()=>{if(timerMode==='stopwatch')timerSeconds++;else if(timerSeconds>0)timerSeconds--;if($('#big-timer'))$('#big-timer').textContent=formatTime(timerSeconds);const st=$('#timer-status');if(st)st.textContent=timerRunning?'집중 중':'일시정지됨'},1000);}
document.addEventListener('click',e=>{
  if(e.target.closest('#mobile-menu')){$('#sidebar').classList.add('open');$('#sidebar-backdrop').classList.add('open')}
  if(e.target.closest('#sidebar-backdrop')){$('#sidebar').classList.remove('open');$('#sidebar-backdrop').classList.remove('open')}
  if(e.target.closest('#timer-toggle')){
    if(timerRunning){timerRunning=false;clearInterval(timerId);if($('#timer-status'))$('#timer-status').textContent='일시정지됨'}else{timerRunning=true;clearInterval(timerId);timerId=setInterval(()=>{if(timerMode==='stopwatch')timerSeconds++;else if(timerSeconds>0)timerSeconds--;if($('#big-timer'))$('#big-timer').textContent=formatTime(timerSeconds);const st=$('#timer-status');if(st)st.textContent=timerRunning?'집중 중':'일시정지됨'},1000);if($('#timer-status'))$('#timer-status').textContent='집중 중'}
  }
  if(e.target.closest('#timer-apply')){
    const input=$('#timer-minutes');
    const minutes=Math.max(1,Math.min(180,Number(input?.value||25)));
    timerRunning=false;clearInterval(timerId);timerMode='pomodoro';timerSeconds=minutes*60;
    if(input)input.value=minutes;
    if($('#big-timer'))$('#big-timer').textContent=formatTime(timerSeconds);
    if($('#timer-status'))$('#timer-status').textContent=`${minutes}분 타이머가 설정되었습니다`;
    toast(`${minutes}분 타이머가 설정되었습니다.`);
  }
  if(e.target.closest('#timer-reset')){
    timerRunning=false;clearInterval(timerId);timerSeconds=timerMode==='stopwatch'?0:25*60;
    if($('#timer-minutes'))$('#timer-minutes').value=25;
    if($('#big-timer'))$('#big-timer').textContent=formatTime(timerSeconds);
    if($('#timer-status'))$('#timer-status').textContent='타이머가 초기화되었습니다';
  }
  if(e.target.closest('#quick-add'))taskDialog();
  if(e.target.closest('#settings-button')){
    if(staticHosting){
      openDialog('개인 설정',`<form class="form-grid" id="profile-form"><div class="field full"><label>닉네임</label><input name="name" value="${escapeHtml(data.profile.name)}" required maxlength="20"></div><div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">취소</button><button type="submit" class="primary-button">저장</button></div></form>`);
      $('#profile-form').addEventListener('submit',ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);data.profile.name=f.get('name').trim();save();$('#side-name').textContent=data.profile.name;$('#side-avatar').textContent=data.profile.name.slice(0,1);closeDialog();toast('닉네임을 이 브라우저에 저장했습니다.')});
      return;
    }
    fetch('/api/me').then(r=>r.json()).then(me=>{
      if(!me.user){openAuthDialog();return;}
      openDialog('개인 설정',`<div style="font-size:12px;line-height:1.8"><b>${escapeHtml(me.user.nickname)}</b>님으로 로그인 중입니다.<br>계정 정보는 서버에 안전하게 저장됩니다.</div><div class="dialog-actions"><button type="button" class="secondary-button" data-action="logout">로그아웃</button><button type="button" class="primary-button" data-action="close-dialog">닫기</button></div>`);
    }).catch(()=>openAuthDialog());
  }
});
$('#global-search').addEventListener('input',e=>{if(e.target.value.trim()){route='community';communityFilter='전체';render();const q=e.target.value.toLower();const matches=data.posts.filter(p=>`${p.title} ${p.category} ${p.tags.join(' ')}`.toLower().includes(q));$('#page-content').querySelector('.community-posts').innerHTML=matches.length?matches.map(postRow).join(''):'<p style="color:var(--muted);font-size:11px;padding:20px 0">검색 결과가 없습니다.</p>';refreshIcons()}else if(route==='community')render()});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#global-search').focus()}});

$('#side-name').textContent=data.profile.name;
$('#side-avatar').textContent=data.profile.name.slice(0,1);
syncServerPosts().then(()=>render());
