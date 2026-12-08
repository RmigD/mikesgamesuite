(() => {
'use strict';
const $=id=>document.getElementById(id), q=new URLSearchParams(location.search);
const game=q.get('game')||'sudoku', names={sudoku:'Sudoku',minesweeper:'Minesweeper',lightsout:'Lights Out',hitori:'Hitori',kakuro:'Kakuro',nurikabe:'Nurikabe',slitherlink:'Slitherlink',binairo:'Binairo',akari:'Akari',shikaku:'Shikaku'};
if(!names[game]) location.replace('../');
$('title').textContent=names[game]; const board=$('board'), status=$('status'), diff=$('difficulty');
let started=Date.now(), interval, finished=false, settings={highScoresEnabled:false}, puzzle={}, elapsed=0, pencil=false;
let restartCurrent=()=>newGame(), lastNurikabeTransform=-1, lastSlitherKey='', lastKakuroKey='';
let seed=0, rng=Math.random, pendingId=Puzzle.idFromUrl(q);
const hasLevels=['sudoku','minesweeper','kakuro','binairo'].includes(game);
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function levelKey(){return hasLevels?diff.value:'standard'}
function linkParams(id,level){let p=new URLSearchParams();p.set('game',game);if(hasLevels)p.set('difficulty',level);p.set('id',String(id));return p}
function linkFor(entry){return location.pathname+'?'+linkParams(entry.id,entry.level).toString()}
function setUrl(){history.replaceState(null,'',location.pathname+'?'+linkParams(seed,levelKey()).toString())}
function promptSave(){Scores.promptSave($('save'),{game,level:levelKey(),seconds:elapsed,id:seed,onSaved:renderScores})}
function renderScores(){let s=$('scores');s.hidden=!Scores.enabled();if(s.hidden)return;Scores.renderList($('score-list'),game,levelKey(),linkFor)}
function setExample(title, text){$('example').querySelector('summary').textContent=title;$('example').querySelector('pre').textContent=text;}
const fmt=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
function clock(){if(finished){clearInterval(interval);return;} $('timer').textContent=fmt(Math.floor((Date.now()-started)/1000));}
function stopClock(){if(finished)return;finished=true;clearInterval(interval);interval=null;elapsed=Math.floor((Date.now()-started)/1000);$('timer').textContent=fmt(elapsed);}
function resetClock(){clearInterval(interval);interval=null;started=Date.now();finished=false;elapsed=0;clock();interval=setInterval(clock,500);status.textContent='';}
function win(){if(finished)return;stopClock();status.textContent=`Solved in ${fmt(elapsed)}!`;if(Scores.enabled())promptSave()}
function setupGrid(r,c){board.replaceChildren();board.style.setProperty("--cols",c);board.classList.remove('sudoku-board');board.style.gridTemplateColumns=`repeat(${c},auto)`;board.style.gridTemplateRows=`repeat(${r},auto)`;}
function cell(i,text,cls,fn){let e=document.createElement('button');e.type='button';e.className='cell '+(cls||'');e.textContent=text??'';e.setAttribute('aria-label',`Cell ${i+1} ${text??''}`);e.addEventListener('click',fn);board.append(e);return e}
function rand(n){return Math.floor(rng()*n)}
function newGame(){seed=pendingId||Puzzle.newId();pendingId=null;rng=Puzzle.mulberry32(seed);$('save').hidden=true;$('puzzle-id').textContent=`Puzzle ID ${seed}`;resetClock();$('pencil').hidden=game!=='sudoku';diff.parentElement.hidden=!hasLevels;[...diff.options].forEach(o=>{o.hidden=(game==='kakuro'||game==='binairo')&&o.value==='medium'});if((game==='kakuro'||game==='binairo')&&diff.value==='medium')diff.value='easy';if(game==='sudoku')sudoku();if(game==='minesweeper')mines();if(game==='lightsout')lights();if(game==='hitori')hitori();if(game==='kakuro')kakuro();if(game==='nurikabe')nurikabe();if(game==='slitherlink')slither();if(game==='binairo')binairo();if(game==='akari')akari();if(game==='shikaku')shikaku();setUrl();renderScores();}
/* ---- Binairo, Akari and Shikaku. Puzzle logic lives in logic.js (no guessing, unique solution). ---- */
function binairo(){
  const n=6, p=Logic.generateBinairo(n,rng,diff.value!=='easy');
  $('instructions').textContent='Fill each white square with ● or ○. Each row and column needs equal ● and ○, no three of one symbol in a row, and no two rows or columns the same. Click a square to cycle it.';
  setExample('Solved Binairo example (fixed sample)','○ ○ ● ● ○ ●\n○ ○ ● ○ ● ●\n● ● ○ ● ○ ○\n○ ● ○ ○ ● ●\n● ○ ● ● ○ ○\n● ● ○ ○ ● ○');
  if(!p){status.textContent='Could not build a puzzle. Try New puzzle.';return}
  const vals=p.givens.slice();
  setupGrid(n,n);
  const check=()=>{if(vals.every((v,i)=>v===p.solution[i]))win()};
  const badLines=()=>{const R=new Set(),C=new Set();const line=(o,k)=>{const a=[];for(let j=0;j<n;j++)a.push(vals[o===0?k*n+j:j*n+k]);return a};
    for(let k=0;k<n;k++)for(const o of [0,1]){const a=line(o,k);const three=a.some((v,j)=>v&&v===a[j+1]&&v===a[j+2]);const over=a.filter(v=>v===1).length>n/2||a.filter(v=>v===2).length>n/2;if(three||over)(o===0?R:C).add(k)}
    for(const o of [0,1]){const full=[];for(let k=0;k<n;k++){const a=line(o,k);if(a.every(v=>v))full.push({k,s:a.join(",")})}for(let x=0;x<full.length;x++)for(let y=x+1;y<full.length;y++)if(full[x].s===full[y].s){(o===0?R:C).add(full[x].k);(o===0?R:C).add(full[y].k)}}
    return {R,C}};
  const draw=()=>{board.replaceChildren();const {R,C}=badLines();vals.forEach((v,i)=>{const r=Math.floor(i/n),c=i%n;const bad=diff.value==="easy"&&(R.has(r)||C.has(c));cell(i,v===1?"●":v===2?"○":"",(p.givens[i]?"given":"")+(bad?" conflict":""),()=>{if(finished||p.givens[i])return;vals[i]=(vals[i]+1)%3;draw();check()})})};
  restartCurrent=()=>{vals.splice(0,vals.length,...p.givens);draw()};
  draw();
}
function akari(){
  const n=7, p=Logic.generateAkari(n,rng);
  $('instructions').textContent='Place lamps on white squares so every white square is lit. A lamp lights its row and column up to a black square. No two lamps may see each other. A number on a black square says how many lamps touch it. Click a square to place or remove a lamp.';
  setExample('Solved Akari example (fixed sample)','2 ● · · · · ·\n● · · · ■ · ·\n· ■ · 0 · · ●\n· · ● · · · ·\n· ● · 1 · ● ·\n■ · · ● 1 1 ■\n■ 0 · · ■ ■ ●');
  if(!p){status.textContent='Could not build a puzzle. Try New puzzle.';return}
  setupGrid(n,n);
  const lamp=Array(n*n).fill(0);
  const rays=i=>{const out=[i],R0=Math.floor(i/n),C0=i%n;for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]]){let R=R0+dr,C=C0+dc;while(R>=0&&R<n&&C>=0&&C<n&&!p.isBlack[R*n+C]){out.push(R*n+C);R+=dr;C+=dc}}return out};
  const lit=i=>rays(i).some(j=>lamp[j]);
  const adjLamps=i=>{const R=Math.floor(i/n),C=i%n;return[[-1,0],[1,0],[0,-1],[0,1]].filter(([a,b])=>R+a>=0&&R+a<n&&C+b>=0&&C+b<n&&lamp[(R+a)*n+C+b]).length};
  const check=()=>{if(lamp.every((v,i)=>v===p.solution[i]))win()};
  const draw=()=>{board.replaceChildren();for(let i=0;i<n*n;i++){
    if(p.isBlack[i]){const k=p.num[i];const bad=k!==null&&adjLamps(i)>k;cell(i,k===null?'■':String(k),'shaded'+(bad?' conflict':''),()=>{});continue}
    const e=cell(i,lamp[i]?'●':'',(lamp[i]?'on':lit(i)?'lit':''),()=>{if(finished)return;lamp[i]=lamp[i]?0:1;draw();check()});
  }};
  restartCurrent=()=>{lamp.fill(0);draw()};
  draw();
}
function shikaku(){
  const n=6, p=Logic.generateShikaku(n,rng);
  $('instructions').textContent='Split the grid into rectangles. Each rectangle holds exactly one number, equal to its area. Click one corner, then the opposite corner. Click a filled square to remove its rectangle.';
  setExample('Solved Shikaku example (fixed sample)','Each letter is one rectangle. Its number is its area.\nA B B C C D\nE E F C C D\nE E F C C D\nE E F C C D\nG G G C C D\nH I I C C J\nA=1  B=2  C=12  D=5  E=6  F=3  G=3  H=1  I=2  J=1');
  if(!p){status.textContent='Could not build a puzzle. Try New puzzle.';return}
  setupGrid(n,n);
  const numAt=new Map(p.nums.map(({i,k})=>[i,k]));
  const solKeys=new Set(p.solution.map(rc=>`${rc.r0},${rc.c0},${rc.h},${rc.w}`));
  const PAL=['#E6D2AD','#D9C7A3','#E3E8CC','#EED9A8','#F2D3C4','#EBDDBE'];
  let rects=[], pending=null;
  const inRect=(rc,i)=>{const R=Math.floor(i/n),C=i%n;return R>=rc.r0&&R<rc.r0+rc.h&&C>=rc.c0&&C<rc.c0+rc.w};
  const rectIndex=i=>rects.findIndex(rc=>inRect(rc,i));
  const check=()=>{if(rects.length===p.solution.length&&rects.every(rc=>solKeys.has(`${rc.r0},${rc.c0},${rc.h},${rc.w}`)))win()};
  const draw=()=>{board.replaceChildren();for(let i=0;i<n*n;i++){
    const ri=rectIndex(i);
    const e=cell(i,numAt.get(i)??'',pending===i?'selected':'',()=>{if(finished)return;click(i)});
    if(ri>=0)e.style.background=PAL[ri%PAL.length];
  }};
  const click=i=>{
    const ri=rectIndex(i);
    if(ri>=0){rects.splice(ri,1);pending=null;status.textContent='';draw();return}
    if(pending===null){pending=i;status.textContent='Now click the opposite corner.';draw();return}
    const a=pending,b=i;
    const rc={r0:Math.min(Math.floor(a/n),Math.floor(b/n)),c0:Math.min(a%n,b%n)};
    rc.h=Math.abs(Math.floor(a/n)-Math.floor(b/n))+1;rc.w=Math.abs(a%n-b%n)+1;
    pending=null;
    for(let r=rc.r0;r<rc.r0+rc.h;r++)for(let c=rc.c0;c<rc.c0+rc.w;c++)if(rectIndex(r*n+c)>=0){status.textContent='That overlaps another rectangle.';draw();return}
    rects.push(rc);status.textContent='';draw();check();
  };
  restartCurrent=()=>{rects=[];pending=null;status.textContent='';draw()};
  draw();
}
$('new').addEventListener('click',newGame);$('restart').addEventListener('click',()=>restartCurrent());
$('pencil').addEventListener('click',()=>{pencil=!pencil;$('pencil').textContent='Pencil marks: '+(pencil?'on':'off')});
$('difficulty').addEventListener('change',newGame);
function sudoku(){
$('instructions').textContent='Fill each row, column and 3×3 box with 1–9. Select a cell, then enter a digit. Pencil mode adds/removes candidate notes.';
let base=[1,2,3,4,5,6,7,8,9], pattern=(r,c)=>(3*(r%3)+Math.floor(r/3)+c)%9;
let nums=shuffle(base), solution=Array.from({length:9},(_,r)=>Array.from({length:9},(_,c)=>nums[pattern(r,c)]));
let rows=shuffle([0,1,2]), bands=shuffle([0,1,2]), order=[];bands.forEach(b=>rows.forEach(x=>order.push(b*3+x)));
solution=order.map(r=>solution[r]);let cols=shuffle([0,1,2]), stacks=shuffle([0,1,2]), co=[];stacks.forEach(b=>cols.forEach(x=>co.push(b*3+x)));solution=solution.map(row=>co.map(c=>row[c]));
let remove={easy:34,medium:46,hard:54}[diff.value], giv=solution.map(r=>r.slice());for(let k=0;k<remove;k++){let r=rand(9),c=rand(9);giv[r][c]=0}
puzzle={solution,giv,values:giv.map(r=>r.slice()),notes:Array.from({length:9},()=>Array.from({length:9},()=>new Set()))};let selected=0;setupGrid(9,9);board.classList.add('sudoku-board');
function draw(){board.replaceChildren();let conflicts=new Set();if(diff.value==='easy'){for(let r=0;r<9;r++)for(let c=0;c<9;c++){let v=puzzle.values[r][c];if(!v)continue;for(let rr=0;rr<9;rr++)for(let cc=0;cc<9;cc++){if((rr!==r||cc!==c)&&puzzle.values[rr][cc]===v&&(rr===r||cc===c||(Math.floor(rr/3)===Math.floor(r/3)&&Math.floor(cc/3)===Math.floor(c/3)))){conflicts.add(r*9+c);conflicts.add(rr*9+cc)}}}}puzzle.values.forEach((row,r)=>row.forEach((v,c)=>{let i=r*9+c,notes=puzzle.notes[r][c],box=(c===2||c===5?'box-right ':'')+(r===2||r===5?'box-bottom ':'');cell(i,v||[...notes].sort().join(''),box+(giv[r][c]?'given ':'')+(selected===i?'selected ':'')+(notes.size?'pencil ':'')+(conflicts.has(i)?'conflict':''),()=>{if(finished||giv[r][c])return;selected=i;if(pencil){let n=prompt('Pencil candidate (1–9):');if(/^[1-9]$/.test(n)){notes.has(+n)?notes.delete(+n):notes.add(+n)}}else{let n=prompt('Enter digit 1–9 (blank clears):');if(n===null)return;puzzle.values[r][c]=/^[1-9]$/.test(n)?+n:0;notes.clear();}draw();check()} )}))}
function check(){if(puzzle.values.every((row,r)=>row.every((v,c)=>v===solution[r][c])))win()}
draw();status.textContent='Select an empty square to enter a value.';
setExample('Solved Sudoku example','5 3 4 | 6 7 8 | 9 1 2\n6 7 2 | 1 9 5 | 3 4 8\n1 9 8 | 3 4 2 | 5 6 7\n------+-------+------\n8 5 9 | 7 6 1 | 4 2 3\n4 2 6 | 8 5 3 | 7 9 1\n7 1 3 | 9 2 4 | 8 5 6\n------+-------+------\n9 6 1 | 5 3 7 | 2 8 4\n2 8 7 | 4 1 9 | 6 3 5\n3 4 5 | 2 8 6 | 1 7 9');
restartCurrent=()=>{puzzle.values=giv.map(r=>r.slice());puzzle.notes=Array.from({length:9},()=>Array.from({length:9},()=>new Set()));selected=0;resetClock();draw();status.textContent='Puzzle restarted.';};
}
function mines(){
$('instructions').textContent='Reveal every safe square. Right-click (or long-press is not supported on all touch screens) to flag a suspected mine. The first revealed square is always safe.';
let n=diff.value==='easy'?8:diff.value==='medium'?10:12, total=n*n, count=Math.round(total*(diff.value==='easy'?.14:.17)), mine=new Set(),open=new Set(),flags=new Set(),first=true,dead=false;
setupGrid(n,n);while(mine.size<count)mine.add(rand(total));let initialMine=new Set(mine);
function around(i){let r=Math.floor(i/n),c=i%n,a=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){let y=r+dr,x=c+dc;if(y>=0&&y<n&&x>=0&&x<n&&(dr||dc))a.push(y*n+x)}return a}
function draw(){board.replaceChildren();for(let i=0;i<total;i++){let e=cell(i,flags.has(i)?'⚑':open.has(i)?(mine.has(i)?'✹':(around(i).filter(x=>mine.has(x)).length||'')):'',mine.has(i)&&open.has(i)?'mine':flags.has(i)?'flag':open.has(i)?'revealed':'covered',()=>reveal(i));e.addEventListener('contextmenu',ev=>{ev.preventDefault();if(!open.has(i)&&!dead){flags.has(i)?flags.delete(i):flags.add(i);draw()}})}}
function reveal(i){if(dead||open.has(i)||flags.has(i))return;if(first){first=false;if(mine.has(i)){mine.delete(i);let j=0;while(mine.has(j)||j===i)j++;mine.add(j)}}if(mine.has(i)){open.add(i);dead=true;draw();status.textContent='Boom! Start a new puzzle to try again.';stopClock();return}let stack=[i];while(stack.length){let x=stack.pop();if(open.has(x)||mine.has(x))continue;open.add(x);if(around(x).every(y=>!mine.has(y)))around(x).forEach(y=>{if(!open.has(y))stack.push(y)})}draw();if(open.size===total-count)win()}
draw();setExample('Solved Minesweeper example','1 1 1 0 0\n1 ⚑ 1 0 0\n1 1 1 0 0\n0 0 0 1 1\n0 0 0 1 ⚑');
restartCurrent=()=>{mine=new Set(initialMine);open.clear();flags.clear();first=true;dead=false;resetClock();draw();status.textContent='Puzzle restarted.';};
}
function lights(){
$('instructions').textContent='Click a light to toggle it and its orthogonal neighbours. Turn every light off.';
let n=5, state=Array(n*n).fill(0);for(let k=0;k<14;k++){let i=rand(n*n),r=Math.floor(i/n),c=i%n;[[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr,dc])=>{let y=r+dr,x=c+dc;if(y>=0&&y<n&&x>=0&&x<n)state[y*n+x]^=1})}setupGrid(n,n);
function draw(){board.replaceChildren();state.forEach((v,i)=>cell(i,v?'●':'',(v?'on':''),()=>{if(finished)return;let r=Math.floor(i/n),c=i%n;[[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr,dc])=>{let y=r+dr,x=c+dc;if(y>=0&&y<n&&x>=0&&x<n)state[y*n+x]^=1});draw();if(state.every(x=>!x))win()}))}
draw();let initial=state.slice();setExample('Solved Lights Out example','● = on, · = off\n· · · · ·\n· · · · ·\n· · · · ·\n· · · · ·\n· · · · ·');
restartCurrent=()=>{state=initial.slice();resetClock();draw();status.textContent='Puzzle restarted.';};
}
function hitori(){
$('instructions').textContent='Shade cells so no number repeats in any row or column. Shaded cells may not touch orthogonally; all unshaded cells must remain connected.';
let n=5, rowOrder=shuffle([0,2,4]), colStarts=shuffle([0,1,2,3]).slice(0,3), perm=shuffle([1,2,3,4,5]), shift=rand(5);
let grid=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>perm[(r+c+shift)%n])), shade=new Set(), target=new Set();
rowOrder.forEach((r,k)=>{let c=colStarts[k];grid[r][c+1]=grid[r][c];target.add(r*n+c+1)});
setupGrid(n,n);
function valid(){for(let r=0;r<n;r++){let a=grid[r].filter((v,c)=>!shade.has(r*n+c));if(new Set(a).size!==a.length)return false}for(let c=0;c<n;c++){let a=grid.map((row,r)=>row[c]).filter((v,r)=>!shade.has(r*n+c));if(new Set(a).size!==a.length)return false}
for(let i of shade){let r=Math.floor(i/n),c=i%n;if([[1,0],[-1,0],[0,1],[0,-1]].some(([y,x])=>shade.has((r+y)*n+c+x)&&r+y>=0&&r+y<n&&c+x>=0&&c+x<n))return false}
let whites=grid.flatMap((row,r)=>row.map((_,c)=>r*n+c)).filter(i=>!shade.has(i));if(!whites.length)return false;let seen=new Set([whites[0]]),st=[whites[0]];while(st.length){let i=st.pop(),r=Math.floor(i/n),c=i%n;[[1,0],[-1,0],[0,1],[0,-1]].forEach(([y,x])=>{let j=(r+y)*n+c+x;if(r+y>=0&&r+y<n&&c+x>=0&&c+x<n&&!shade.has(j)&&!seen.has(j)){seen.add(j);st.push(j)}})}return seen.size===whites.length}
function draw(){board.replaceChildren();grid.flat().forEach((v,i)=>cell(i,v,shade.has(i)?'shaded':'',()=>{if(finished)return;shade.has(i)?shade.delete(i):shade.add(i);draw();if(shade.size===target.size&&[...target].every(x=>shade.has(x))&&valid())win()}))}
draw();status.textContent='Shade the duplicate cells to solve this board.';setExample('Solved Hitori example','1 2 ■ 4 5\n2 ■ 4 5 1\n3 4 5 ■ 2\n4 5 1 2 3\n5 1 2 3 4\n■ = shaded');
restartCurrent=()=>{shade.clear();resetClock();draw();status.textContent='Puzzle restarted.';};
}
function kakuro(){
$('instructions').textContent='Digits 1–9 each appear once. Easy accepts any arrangement that matches the clues; Hard has a single solution. Drag a digit onto another square to swap them, or tap one square and then another. Each across and down run must match its clue.';
setExample('Solved Kakuro example (fixed sample)','      ↓12 ↓15 ↓18\n→6     1   2   3\n→15    4   5   6\n→24    7   8   9\nAcross: 1+2+3=6; 4+5+6=15; 7+8+9=24\nDown: 1+4+7=12; 2+5+8=15; 3+6+9=18');
const p=Logic.generateKakuro(rng,diff.value==='hard');
if(!p){status.textContent='Could not build a puzzle. Try New puzzle.';return}
setupGrid(4,4);
let tiles=p.start.slice(), sel=null, drag=null;
const runOk=(a,sum)=>a.reduce((x,y)=>x+y,0)===sum;
const rowOk=()=>[0,1,2].map(r=>runOk([tiles[r*3],tiles[r*3+1],tiles[r*3+2]],p.rowSums[r]));
const colOk=()=>[0,1,2].map(c=>runOk([tiles[c],tiles[c+3],tiles[c+6]],p.colSums[c]));
const check=()=>{if(rowOk().every(Boolean)&&colOk().every(Boolean))win()};
const clues=['','↓'+p.colSums[0],'↓'+p.colSums[1],'↓'+p.colSums[2],'→'+p.rowSums[0],'','','','→'+p.rowSums[1],'','','','→'+p.rowSums[2],'','',''];
function draw(){
  board.replaceChildren();
  const R=rowOk(), C=colOk();
  for(let i=0;i<16;i++){
    const r=Math.floor(i/4), c=i%4;
    if(!r&&!c){cell(i,'╲','shaded',()=>{});continue}
    if(!r||!c){const done=!r?C[c-1]:R[r-1];cell(i,clues[i],'shaded'+(done?' resolved':''),()=>{});continue}
    const k=(r-1)*3+(c-1);
    const e=cell(i,String(tiles[k]),(R[r-1]||C[c-1])?'resolved':'',()=>{});
    e.dataset.k=k;
    if(sel===k)e.classList.add('selected');
    if(drag&&drag.k===k)e.classList.add('dragging');
  }
  board.style.touchAction='none';
}
const swap=(a,b)=>{[tiles[a],tiles[b]]=[tiles[b],tiles[a]]};
const tileAt=ev=>{const t=document.elementFromPoint(ev.clientX,ev.clientY);const el=t&&t.closest('.cell');return el&&el.dataset.k!==undefined?+el.dataset.k:null};
board.onpointerdown=ev=>{
  if(finished||ev.button>0)return;
  const el=ev.target.closest('.cell');
  if(!el||el.dataset.k===undefined)return;
  drag={k:+el.dataset.k,x:ev.clientX,y:ev.clientY,moved:false};
  try{board.setPointerCapture(ev.pointerId)}catch(_){}
};
board.onpointermove=ev=>{
  if(!drag)return;
  if(Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>6&&!drag.moved){drag.moved=true;draw()}
};
board.onpointerup=ev=>{
  if(!drag)return;
  const d=drag; drag=null;
  const target=tileAt(ev);
  if(target!==null&&target!==d.k){
    if(sel!==null&&sel!==d.k){sel=null}
    swap(d.k,target);sel=null;draw();check();return;
  }
  if(!d.moved){
    if(sel===null)sel=d.k;
    else if(sel!==d.k){swap(sel,d.k);sel=null;draw();check();return}
    else sel=null;
  }
  draw();
};
board.onpointercancel=()=>{drag=null;draw()};
draw();
restartCurrent=()=>{tiles=p.start.slice();sel=null;drag=null;resetClock();draw();status.textContent='Puzzle restarted.';};
}
function nurikabe(){
$('instructions').textContent='Shade sea cells. Each number is an island of that size containing that number. Islands must not touch. The sea must be one connected region with no 2×2 block of shaded cells.';
setExample('Solved Nurikabe example (fixed sample)','■ ■ ■ ■ 2\n■ 2 · ■ ·\n■ ■ ■ ■ ■\n■ · 2 ■ ·\n■ ■ ■ 3 ·\n■ = sea (shaded); · = island; numbers are islands of that size');
const n=5; let p=null;
for(let t=0;t<60&&!p;t++){p=Logic.generateNurikabe(n,rng);if(!p){seed=Puzzle.newId();rng=Puzzle.mulberry32(seed);$('puzzle-id').textContent=`Puzzle ID ${seed}`}}
if(!p){status.textContent='Could not build a puzzle. Try New puzzle.';return}
const nums=new Map(p.clues.map(c=>[c.i,c.k]));
const seaSol=p.solution.map(v=>v===-2);
const shaded=Array(n*n).fill(false);
setupGrid(n,n);
const check=()=>{if(shaded.every((v,i)=>v===seaSol[i]))win()};
const draw=()=>{board.replaceChildren();for(let i=0;i<n*n;i++){const k=nums.get(i);cell(i,k===undefined?'':String(k),k!==undefined?'given':shaded[i]?'shaded':'',()=>{if(finished||k!==undefined)return;shaded[i]=!shaded[i];draw();check()})}};
restartCurrent=()=>{shaded.fill(false);resetClock();draw();status.textContent='Puzzle restarted.';};
draw();
}
function slither(){
$('instructions').textContent='Click an edge to cycle blank → line → X. Draw one continuous, non-branching loop that satisfies every clue.';
let n=4,r1=rand(3),c1=rand(3),r2=r1+1+rand(4-r1),c2=c1+1+rand(4-c1),key=`${r1},${c1},${r2},${c2}`;let h=Array((n+1)*n).fill(0),v=Array(n*(n+1)).fill(0);
for(let c=c1;c<c2;c++){h[r1*n+c]=1;h[r2*n+c]=1}
for(let r=r1;r<r2;r++){v[r*(n+1)+c1]=1;v[r*(n+1)+c2]=1}
let clues=Array(n*n).fill(0);
for(let r=0;r<n;r++)for(let c=0;c<n;c++)clues[r*n+c]=Number(h[r*n+c]===1)+Number(h[(r+1)*n+c]===1)+Number(v[r*(n+1)+c]===1)+Number(v[r*(n+1)+c+1]===1);
h.fill(0);v.fill(0);let edges=[],edgeEls=[];setupGrid(2*n+1,2*n+1);
for(let r=0;r<2*n+1;r++)for(let c=0;c<2*n+1;c++){let isH=r%2===0&&c%2===1,isV=r%2===1&&c%2===0;if(isH||isV){let arr=isH?h:v,idx=isH?(r/2)*n+Math.floor(c/2):Math.floor(r/2)*(n+1)+c/2;let e=cell(idx,'','edge',()=>{if(finished)return;arr[idx]=(arr[idx]+1)%3;e.textContent=arr[idx]===1?'━':arr[idx]===2?'×':'';e.className='cell edge '+(arr[idx]===1?'on':'');check()});edges.push({isH,idx,el:e});edgeEls.push(e)}else if(r%2&&c%2)cell(0,clues[Math.floor(r/2)*n+Math.floor(c/2)],'given',()=>{});else cell(0,'','',()=>{})}
function check(){for(let r=0;r<n;r++)for(let c=0;c<n;c++){let sum=Number(h[r*n+c]===1)+Number(h[(r+1)*n+c]===1)+Number(v[r*(n+1)+c]===1)+Number(v[r*(n+1)+c+1]===1);if(sum!==clues[r*n+c])return}
let degree=Array((n+1)*(n+1)).fill(0),adj=Array.from({length:degree.length},()=>[]);for(let r=0;r<=n;r++)for(let c=0;c<n;c++)if(h[r*n+c]===1){let x=r*(n+1)+c,y=x+1;degree[x]++;degree[y]++;adj[x].push(y);adj[y].push(x)}for(let r=0;r<n;r++)for(let c=0;c<=n;c++)if(v[r*(n+1)+c]===1){let x=r*(n+1)+c,y=(r+1)*(n+1)+c;degree[x]++;degree[y]++;adj[x].push(y);adj[y].push(x)}
let active=degree.map((d,i)=>d?i:-1).filter(x=>x>=0);if(!active.length||active.some(i=>degree[i]!==2))return;let seen=new Set([active[0]]),stack=[active[0]];while(stack.length){let x=stack.pop();adj[x].forEach(y=>{if(!seen.has(y)){seen.add(y);stack.push(y)}})}if(seen.size===active.length)win()}
setExample('Solved Slitherlink example','2 1 1 2\n1 0 0 1\n1 0 0 1\n2 1 1 2\nSolved loop: one continuous line around the outside border; each loop vertex has degree 2.');
restartCurrent=()=>{h.fill(0);v.fill(0);edges.forEach(({el})=>{el.textContent='';el.className='cell edge'});resetClock();status.textContent='Puzzle restarted.';};
}
// Load the settings first, so a fast win can't skip the score prompt. A link sets the difficulty too.
const linkLevel=q.get('difficulty');
if(linkLevel&&[...diff.options].some(o=>o.value===linkLevel))diff.value=linkLevel;
Scores.ready.finally(()=>newGame());
})();
