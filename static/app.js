'use strict';
const $ = id => document.getElementById(id);
const names = {jacobi:'Jacobi',gs:'Gauss–Seidel',sor:'SOR',ssor:'SSOR'};
const notes = {
  jacobi:'Đọc tất cả láng giềng từ bước cũ. Các giá trị mới chỉ được dùng ở bước tiếp theo.',
  gs:'Quét trái → phải, trên → dưới. Dùng ngay giá trị mới của láng giềng đã được quét.',
  sor:'Cùng thứ tự với Gauss–Seidel; trộn giá trị cũ với giá trị đề xuất bằng hệ số ω.',
  ssor:'Một bước = quét SOR xuôi rồi quét SOR ngược. Lượt ngược dùng kết quả vừa tính của lượt xuôi.'
};
const state = {problem:null, config:null, results:[], data:null, result:null, x:[], selected:24,
  row:null, index:0, sequence:[], playing:false, lastTime:0, job:null, busy:false, tab:'plate',
  traceUpdate:null, k:0, scale:[0,100], previewVersion:0};
const HEAT_PALETTE = [[42,89,166],[91,184,209],[247,247,239],[244,165,70],[194,49,55]];
// One palette drives both the canvas and the legend. The midpoint is the
// middle of the displayed numeric range, not an assumed physical zero.
document.querySelector('.legend i').style.background=`linear-gradient(90deg,${HEAT_PALETTE.map((rgb,i)=>`rgb(${rgb.join(',')}) ${i*25}%`).join(',')})`;
document.querySelector('.legend').title='Xanh: giá trị thấp; đỏ: giá trị cao. Hai đầu là giá trị của thang đang hiển thị.';
const fmt = (x,d=2) => Number(x).toLocaleString('vi-VN',{minimumFractionDigits:d,maximumFractionDigits:d});
const sci = x => x===null || x===undefined ? '—' : x===0 ? '0' : Math.abs(x)<.001 || Math.abs(x)>=1e5 ? x.toExponential(2).replace('.',',') : fmt(x,3);
const bytes = x => {const units=['B','KiB','MiB','GiB','TiB','PiB'];let k=0;while(x>=1024&&k<units.length-1){x/=1024;k++;}return `${fmt(x,k?2:0)} ${units[k]}`;};
const sub = value => String(value).replace(/[0-9-]/g,s=>'₀₁₂₃₄₅₆₇₈₉'['0123456789'.indexOf(s)]||'₋');
function error(message){$('error').textContent=message||'';$('error').classList.toggle('hidden',!message);}
async function api(url,body){
  const res=await fetch(url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();
  if(!res.ok){const detail=Array.isArray(data.detail)?data.detail.map(e=>`${e.loc.join('.')}: ${e.msg}`).join('; '):data.detail;throw new Error(detail||`HTTP ${res.status}`);}
  return data;
}
function problemConfig(){
  for(const id of ($('model').value==='poisson'?['n','top','bottom','left','right','strength']:['nodeCount',...($('model').value==='springs'?['stiffness','force','loadNode']:['resistance','voltage'])])){
    if(!$(id).checkValidity())throw new Error(`Giá trị không hợp lệ: ${$(id).closest('label')?.textContent.trim()||id}.`);
  }
  return {n:Number($('n').value),preset:$('preset').value,top:+$('top').value,bottom:+$('bottom').value,left:+$('left').value,right:+$('right').value,source:$('source').value,strength:+$('strength').value,...networkConfig()};
}
function requestConfig(all){
  for(const id of ['maxiter','initial',...(['sor','ssor'].includes($('method').value)||all?['omega']:[])])if(!$(id).checkValidity())throw new Error(`Hãy kiểm tra tham số ${id}.`);
  return {problem:problemConfig(),methods:all?Object.keys(names):[$('method').value],omega:all||['sor','ssor'].includes($('method').value)?+$('omega').value:1,rtol:+$('rtol').value,atol:1e-12,maxiter:+$('maxiter').value,initial:+$('initial').value,iteration_rate:$('slowSolve').checked?2**+$('speed').value:0,time_budget:+$('timeBudget').value};
}
function controls(){
  configureNetworks();
  $('boundaryControls').classList.toggle('hidden',$('preset').value==='ones');
  $('onesHelp').classList.toggle('hidden',$('preset').value!=='ones');
  $('strengthLabel').classList.toggle('hidden',$('source').value==='none');
  $('omegaControls').classList.toggle('hidden',!['sor','ssor'].includes($('method').value));
  $('totalGrid').textContent=`${+$('n').value+2} × ${+$('n').value+2}`;
  $('methodNote').textContent=methodExplanation(state.result?.method||$('method').value);
  const units=$('playMode').value==='nodes'?'nút':'bước';
  $('speedLabel').textContent=`${fmt(2**+$('speed').value,2).replace(/,00$/,'')} ${units}/s`;
}
function setBusy(busy){
  state.busy=busy;
  document.querySelectorAll('.settings input,.settings select,.settings button').forEach(e=>{e.disabled=busy;});
  $('cancel').classList.toggle('hidden',!busy);$('cancel').disabled=false;
  for(const id of ['play','next','rewind','scrub','playMode'])$(id).disabled=busy;
  $('speed').previousElementSibling.firstChild.textContent=busy?'Tốc độ giải ':'Tốc độ phát ';
}
function pause(){state.playing=false;$('play').textContent='▶';}
function clearRun(){
  pause();state.results=[];state.result=null;state.data=null;state.sequence=[];state.index=0;state.traceUpdate=null;state.k=0;
  $('computeTime').textContent='—';$('referenceError').textContent='—';$('chartLegend').replaceChildren();
  $('comparisonContent').className='empty-state';$('comparisonContent').innerHTML='<span>4</span><h3>Bốn cách giải cùng một bài toán.</h3><p>Chọn “So sánh cả 4 phương pháp” để đo trên cấu hình hiện tại.</p>';
  $('playMode').querySelector('[value=nodes]').disabled=true;
  $('playCaption').textContent='Chạy mô phỏng để phát lại';$('frameCount').textContent='0 / 0';$('scrub').max='0';$('scrub').value='0';
}
let previewTimer;
function changed(){
  const hadResults=state.results.length>0;
  clearRun();controls();
  if(hadResults)$('staleNotice').classList.remove('hidden');
  clearTimeout(previewTimer);const version=++state.previewVersion;
  previewTimer=setTimeout(()=>preview(version),180);
}
async function preview(version=++state.previewVersion){
  try{
    const config=problemConfig();const data=await api('/api/problem',config);
    if(version!==state.previewVersion||state.busy)return;
    error('');state.config=config;state.problem=data;state.x=Array(data.N).fill(+$('initial').value||0);state.selected=Math.min(state.selected,data.N-1);
    state.scale=[Math.min(0,...Object.values(data.boundary)),Math.max(1,...Object.values(data.boundary))];
    updateProblem();render();
  }catch(e){if(version===state.previewVersion)error(e.message);}
}
function updateProblem(){
  const p=state.problem;if(!p)return;
  $('metricN').textContent=(p.full_N||p.N).toLocaleString('vi-VN');$('metricNnz').textContent=p.nnz.toLocaleString('vi-VN');$('metricH').textContent=fmt(p.h,6);
  $('capacityHint').textContent=p.matrix_free&&!p.graph?`${p.full_n.toLocaleString('vi-VN')} × ${p.full_n.toLocaleString('vi-VN')} = ${p.full_N.toLocaleString('vi-VN')} ẩn. Tính stencil float64; ảnh lấy mẫu ${p.n} × ${p.n}. Bộ đệm tối đa khoảng ${bytes(p.working_bytes)}.`:`N = ${p.N.toLocaleString('vi-VN')} ẩn · ma trận CSR.`;
  $('downloadMatrix').textContent=p.matrix_free?'Tải mô tả stencil (.json)':'Tải A, b (.json)';
  $('metricMemory').textContent=`${bytes(p.csr_bytes)} / ${bytes(p.dense_bytes)}`;
  $('metricMemory').previousElementSibling.textContent=p.matrix_free?'ƯỚC TÍNH CSR / MA TRẬN ĐẶC':'LƯU CSR / MA TRẬN ĐẶC';
  $('omegaHint').textContent=fmt(p.omega_sor,4);$('rowIndex').max=p.full_N||p.N;
  $('unit').textContent=state.config.preset==='ones'?'':'°C';
  $('residualLabel').textContent=p.norm_b?'‖r‖₂ / ‖b‖₂':'‖r‖₂ · b = 0';
  $('sparsityCaption').textContent=`A : ${p.full_N||p.N} × ${p.full_N||p.N} · ${p.nnz} hệ số ≠ 0. ${p.occupancy_aggregated?'Ảnh gom nhiều phần tử vào mỗi ô; không phải từng hệ số.':'Mỗi chấm là một hệ số khác 0.'}`;
  $('matrixStats').innerHTML=`Mật độ: <b>${fmt(100*p.density,6)}%</b><br>${p.matrix_free?'Nếu dựng CSR (ước tính)':'CSR thực tế'}: ${bytes(p.csr_bytes)}<br>Nếu lưu đặc float64: ${bytes(p.dense_bytes)}<br>nnz = 5n² − 4n = ${p.nnz}${p.matrix_free?'<br>Đang tính stencil; không cấp phát A.':''}`;
  networkInfo();
}
async function run(all=false){
  let req;try{req=requestConfig(all);}catch(e){error(e.message);return;}
  clearTimeout(previewTimer);state.previewVersion++;clearRun();error('');setBusy(true);$('staleNotice').classList.add('hidden');
  $('jobStatus').textContent='Đang tạo hệ và tính trên Python…';
  try{
    state.config=req.problem;state.problem=await api('/api/problem',req.problem);state.x=Array(state.problem.N).fill(req.initial);
    state.selected=Math.min(state.selected,state.problem.N-1);state.scale=[Math.min(0,...Object.values(state.problem.boundary),req.initial),Math.max(1,...Object.values(state.problem.boundary),req.initial)];updateProblem();render();
    const {id}=await api('/api/solve',req);state.job=id;
    let status;
    let revision=-1;
    while(true){
      status=await api(`/api/jobs/${id}`);
      if(status.progress&&status.progress.revision!==revision){showLive(status.progress);revision=status.progress.revision;}
      if(['done','cancelled','error'].includes(status.status))break;
      if(status.progress)$('jobStatus').textContent=`${names[status.progress.method]} · bước ${status.progress.iteration} · phần dư ${sci(status.progress.residual)}`;
      await new Promise(r=>setTimeout(r,100));
    }
    if(status.status==='error')throw new Error(status.error||'Không tính được.');
    const data=await api(`/api/jobs/${id}/result`);
    if(!data.results.length){$('jobStatus').textContent='Đã dừng trước khi có kết quả.';return;}
    state.data=data;state.config=data.config.problem;state.problem=data.problem;state.results=data.results;
    // All stored states, including SOR overshoot, share one fixed color scale.
    let min=Math.min(0,...Object.values(data.problem.boundary)),max=Math.max(1,...Object.values(data.problem.boundary));
    for(const r of state.results)for(const f of r.frames)for(const v of f.x){min=Math.min(min,v);max=Math.max(max,v);}
    for(const v of data.reference?.x||[]){min=Math.min(min,v);max=Math.max(max,v);}
    state.scale=[min,max];state.selected=Math.min(state.selected,data.problem.N-1);updateProblem();
    $('playMode').value='iterations';
    selectResult(state.results.find(r=>r.method===$('method').value)?.method||state.results[0].method);
    state.index=state.sequence.length-1;applyFrame();
    comparison();
    const allConverged=state.results.every(r=>r.status==='converged');
    $('jobStatus').textContent=allConverged?'Đã hội tụ · có thể phát lại và đi từng bước':`Đã dừng · ${state.results.map(r=>`${names[r.method]}: ${statusName(r.status)}`).join('; ')}`;
    if(all)setTab('comparison');
  }catch(e){error(e.message);$('jobStatus').textContent='Không hoàn tất phép tính.';}
  finally{state.job=null;setBusy(false);controls();}
}
function showLive(p){
  state.k=p.iteration;state.x=p.x;state.traceUpdate=null;
  let r=state.results.find(r=>r.method===p.method);
  if(!r){r={method:p.method,history:[],iterations:0};state.results.push(r);}
  r.history=p.history;r.iterations=p.iteration;state.result=r;
  for(const v of p.x){state.scale[0]=Math.min(state.scale[0],v);state.scale[1]=Math.max(state.scale[1],v);}
  $('computeTime').textContent=`${fmt(p.compute_ms,2)} ms`;
  $('playCaption').textContent=`TRỰC TIẾP · ${names[p.method]} · bước ${p.iteration}`;
  $('frameCount').textContent=$('slowSolve').checked?`${2**+$('speed').value} bước/s`:'Tốc độ máy';
  $('methodNote').textContent=methodExplanation(p.method);render();
}
function statusName(s){return {converged:'hội tụ',maxiter:'hết số bước',cancelled:'đã dừng',time_limit:'hết giới hạn thời gian'}[s]||s;}
function selectResult(method){
  pause();state.result=state.results.find(r=>r.method===method);if(!state.result)return;
  $('playMode').querySelector('[value=nodes]').disabled=!state.result.trace.length;
  if(!state.result.trace.length)$('playMode').value='iterations';
  $('computeTime').textContent=`${fmt(state.result.compute_ms,2)} ms`;
  $('referenceError').textContent=state.problem.matrix_free?'Không giải trực tiếp':sci(state.result.reference_error);
  $('errorLabel').textContent=state.problem.matrix_free?'NGHIỆM ĐỐI CHIẾU':`SAI KHÁC ${state.result.reference_error_relative?'TƯƠNG ĐỐI':'TUYỆT ĐỐI'} VỚI NGHIỆM LƯỚI`;
  controls();buildSequence();
  $('chartLegend').replaceChildren(...state.results.map(r=>{const b=document.createElement('button');b.textContent=names[r.method];b.className=r===state.result?'active':'';b.onclick=()=>{selectResult(r.method);comparison();};return b;}));
  render();
}
function buildSequence(){
  pause();const r=state.result;if(!r)return;
  if($('playMode').value==='nodes'&&r.trace.length){
    state.sequence=[{kind:'start',x:r.trace[0].base,k:0}];
    r.trace.forEach(sweep=>sweep.updates.forEach((update,pos)=>state.sequence.push({kind:'node',sweep,update,pos,k:sweep.iteration})));
  }else state.sequence=r.frames.map(frame=>({kind:'frame',...frame}));
  state.index=0;$('scrub').max=Math.max(0,state.sequence.length-1);applyFrame();
}
function applyFrame(){
  const frame=state.sequence[state.index];if(!frame)return;
  state.traceUpdate=null;
  if(frame.kind==='node'){
    state.x=frame.sweep.base.slice();for(let i=0;i<=frame.pos;i++){const u=frame.sweep.updates[i];state.x[u.index]=u.new;}
    state.selected=frame.update.index;state.traceUpdate=frame.update;state.k=frame.k;
    $('playCaption').textContent=`${names[state.result.method]} · bước ${frame.k} · ${frame.sweep.direction==='backward'?'quét ngược':'quét xuôi'} · nút ${frame.update.index+1}`;
  }else{
    state.x=frame.x.slice();state.k=frame.k;
    $('playCaption').textContent=`${names[state.result.method]} · bước ${frame.k} / ${state.result.iterations}${state.result.snapshot_stride>1?` · ảnh lấy cách ${state.result.snapshot_stride} bước`:''}`;
  }
  $('scrub').value=state.index;$('frameCount').textContent=`${state.index+1} / ${state.sequence.length}`;
  render();
}
function setTab(tab){state.tab=tab;document.querySelectorAll('.tabs button').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-selected',String(b.dataset.tab===tab));});document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${tab}`));render();}
function canvas(id){
  const element=$(id),ctx=element.getContext('2d');
  if(id==='convergence'){
    const rect=element.getBoundingClientRect();
    const width=Math.max(240,Math.round(rect.width)),height=Math.round(rect.height)||190,ratio=devicePixelRatio||1;
    element.width=Math.round(width*ratio);element.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);return [ctx,width,height];
  }
  ctx.clearRect(0,0,element.width,element.height);return [ctx,element.width,element.height];
}
function heatRGB(v){
  const [lo,hi]=state.scale,t=Math.max(0,Math.min(1,(v-lo)/(hi-lo||1)))*(HEAT_PALETTE.length-1);
  const i=Math.min(HEAT_PALETTE.length-2,Math.floor(t)),f=t-i;
  return HEAT_PALETTE[i].map((c,k)=>Math.round(c+(HEAT_PALETTE[i+1][k]-c)*f));
}
function color(v){return `rgb(${heatRGB(v).join(',')})`;}
function heatTextColor(v){
  const rgb=heatRGB(v).map(c=>{const s=c/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;});
  const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  return luminance<.179?'#ffffff':'#161b22';
}
function boundaryValue(i,j){const {n,boundary:b}=state.problem;if(i===0&&j===0)return(b.top+b.left)/2;if(i===0&&j===n+1)return(b.top+b.right)/2;if(i===n+1&&j===0)return(b.bottom+b.left)/2;if(i===n+1&&j===n+1)return(b.bottom+b.right)/2;if(i===0)return b.top;if(i===n+1)return b.bottom;if(j===0)return b.left;if(j===n+1)return b.right;return state.x[(i-1)*n+j-1];}
function plate(){
  if(state.problem?.graph){drawNetwork();return;}
  fitPlate();
  document.querySelector('.plate-figure .caption').textContent=state.busy?'Xanh: thấp · đỏ: cao. Đang nhận bước lặp thật; thang mở rộng nếu cần.':state.problem?.matrix_free?'Xanh: thấp · đỏ: cao. Ảnh lấy mẫu; bấm ô để xem giá trị trên lưới gốc.':'Xanh: thấp · đỏ: cao. Bấm một điểm để xem ẩn và các láng giềng.';
  if(!state.problem)return;const [c,W,H]=canvas('plate'),n=state.problem.n,pad=76,size=690,cell=size/(n+2);
  c.font='22px GoogleSansFlex, Segoe UI, Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#727982';
  c.fillText(`Mép trên · ${fmt(state.problem.boundary.top,0)}`,pad+size/2,36);
  c.fillText(`Mép dưới · ${fmt(state.problem.boundary.bottom,0)}`,pad+size/2,H-21);
  for(let i=0;i<n+2;i++)for(let j=0;j<n+2;j++){
    const v=boundaryValue(i,j),x=pad+j*cell,y=pad+i*cell;
    c.fillStyle=color(v);c.fillRect(x,y,cell+.3,cell+.3);
    if(n<=31){c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=n<=15?1.4:.7;c.strokeRect(x,y,cell,cell);}
    if(n<=9&&$('showValues').checked){c.fillStyle=heatTextColor(v);c.font=`${Math.min(28,cell*.29)}px GoogleSansFlex, Segoe UI, Arial`;c.fillText(fmt(v,n<=5?1:0),x+cell/2,y+cell/2);}
  }
  const i=Math.floor(state.selected/n)+1,j=state.selected%n+1;
  if(!state.problem.matrix_free)for(const [di,dj]of [[-1,0],[1,0],[0,-1],[0,1]]){c.strokeStyle='rgba(31,111,192,.6)';c.lineWidth=2;c.setLineDash([4,4]);c.strokeRect(pad+(j+dj)*cell+2,pad+(i+di)*cell+2,cell-4,cell-4);}
  c.setLineDash([]);c.strokeStyle='#202124';c.lineWidth=3;c.strokeRect(pad+j*cell+1,pad+i*cell+1,cell-2,cell-2);
  c.strokeStyle='#b9c0c7';c.lineWidth=1;c.strokeRect(pad,pad,size,size);
  $('scaleMin').textContent=`${fmt(state.scale[0],1)}${state.config.preset==='plate'?' °C':''}`;$('scaleMax').textContent=`${fmt(state.scale[1],1)}${state.config.preset==='plate'?' °C':''}`;
  $('plateTitle').textContent=state.result?`${names[state.result.method]} · ${state.k===0?'bắt đầu từ x₀':`bước ${state.k}`}`:'Biên đã biết. Bên trong cần tìm.';
}
function variable(m){return `<msub><mi>x</mi><mn>${m}</mn></msub>`;}
function rowInfo(){
  const p=state.problem,n=p.n,m=state.selected,i=Math.floor(m/n),j=m%n,cols=[];
  if(i>0)cols.push(m-n);if(j>0)cols.push(m-1);cols.push(m);if(j<n-1)cols.push(m+1);if(i<n-1)cols.push(m+n);
  cols.sort((a,b)=>a-b);
  // Count nonzeros before row m, using the exact five-point topology.
  let ptr=0;for(let k=0;k<m;k++){const r=Math.floor(k/n),s=k%n;ptr+=1+(r>0)+(r<n-1)+(s>0)+(s<n-1);}
  return {cols,values:cols.map(k=>k===m?4:-1),ptr,i,j,m,rhs:p.b[m]};
}
function inspector(){
  if(state.problem?.graph){networkInspector();return;}
  if(!state.problem)return;const {cols,values,ptr,i,j,m,rhs}=rowInfo(),n=state.problem.n;
  if(state.problem.matrix_free){largeInspector();return;}
  $('nodeName').innerHTML=`u${sub(i+1)},${sub(j+1)} <span>↔ x${sub(m+1)}</span>`;$('nodeValue').textContent=fmt(state.x[m]);$('rowIndex').value=m+1;
  const positions=[null,[i,j+1],null,[i+1,j],[i+1,j+1],[i+1,j+2],null,[i+2,j+1],null];
  $('stencil').replaceChildren(...positions.map((p,idx)=>{const s=document.createElement('span');if(!p){s.className='blank';return s;}const [r,c]=p,inside=r>0&&r<=n&&c>0&&c<=n;let v=boundaryValue(r,c);const u=inside&&state.traceUpdate?.neighbors.find(v=>v.index===(r-1)*n+c-1);if(u)v=u.value;s.textContent=fmt(v,2);s.className=idx===4?'center':!inside?'boundary':u?.fresh?'fresh':'';s.title=idx===4?'Giá trị hiện tại':!inside?'Biên đã biết':u?u.fresh?'Đã cập nhật trong lượt quét này':'Giá trị đầu lượt quét':'Láng giềng trong';return s;}));
  const equation=`<math><mn>4</mn>${variable(m+1)}${cols.filter(k=>k!==m).map(k=>`<mo>−</mo>${variable(k+1)}`).join('')}<mo>=</mo><mn>${fmt(rhs,4)}</mn></math>`;
  $('selectedEquation').innerHTML=equation;
  $('nodeEquation').innerHTML=`<math><mn>4</mn>${variable(m+1)}<mo>−</mo><mtext>láng giềng trong</mtext><mo>=</mo><mn>${fmt(rhs,3)}</mn></math>`;
  let bc=0;if(i===0)bc+=state.problem.boundary.top;if(i===n-1)bc+=state.problem.boundary.bottom;if(j===0)bc+=state.problem.boundary.left;if(j===n-1)bc+=state.problem.boundary.right;
  $('rhsExplanation').textContent=`Hàng ${m+1} ↔ điểm (i=${i+1}, j=${j+1}). b${sub(m+1)} = h²f + đóng góp biên = ${fmt(rhs-bc,4)} + ${fmt(bc,4)} = ${fmt(rhs,4)}.`;
  if(state.traceUpdate){const u=state.traceUpdate,method=state.result.method,w=state.result.omega;
    $('updateDetail').innerHTML=`Cũ: ${fmt(u.old,4)}<br>Đề xuất (b + tổng láng giềng trong) / 4: <strong>${fmt(u.raw,4)}</strong><br>${['sor','ssor'].includes(method)?`Mới = (1 − ${fmt(w,3)}) × cũ + ${fmt(w,3)} × đề xuất<br>`:''}Đã cập nhật: <strong>${fmt(u.new,4)}</strong><br>${method==='jacobi'?'Láng giềng đều đọc từ bước cũ.':'Ô viền xanh đậm: láng giềng đã cập nhật trong lượt này.'}`;
  }else $('updateDetail').textContent='Mỗi điểm trong tạo một phương trình. Biên đã biết được chuyển sang vế phải b. Chọn phát từng nút để xem phép cập nhật.';
  $('xVector').textContent='[ '+state.x.slice(0,12).map(v=>fmt(v,3)).join('; ')+(n*n>12?'; …':'')+' ]ᵀ';
  $('bVector').textContent='[ '+state.problem.b.slice(0,12).map(v=>fmt(v,3)).join('; ')+(n*n>12?'; …':'')+' ]ᵀ';
  $('csrLabel').textContent=`HÀNG ${m+1} / CSR · CHỈ SỐ ${m}`;
  $('csrRow').innerHTML=`indptr[${m}:${m+2}] = <b>[${ptr}, ${ptr+cols.length}]</b><br>indices[${ptr}:${ptr+cols.length}] = [${cols.join(', ')}]<br>data[${ptr}:${ptr+cols.length}] = [${values.join(', ')}]`;
}
function matrix(){
  if(!state.problem)return;const p=state.problem,[c,W,H]=canvas('sparsity'),size=p.occupancy.length,pad=38,side=W-2*pad,s=side/size;
  c.fillStyle='#f8fafc';c.fillRect(pad,pad,side,side);c.fillStyle='#202124';
  for(let i=0;i<size;i++)for(let j=0;j<size;j++)if(p.occupancy[i][j])c.fillRect(pad+j*s,pad+i*s,Math.max(1.1,s*.7),Math.max(1.1,s*.7));
  c.strokeStyle='#1f6fc0';c.lineWidth=2;c.strokeRect(pad,pad+(p.network_sampled?p.sample_indices[state.selected]/p.full_N:state.selected/p.N)*side,side,Math.max(2,side/(p.full_N||p.N)));
  c.fillStyle='#727982';c.font='17px GoogleSansFlex, Segoe UI';c.textAlign='center';c.fillText(`cột · 1 … ${p.full_N||p.N}`,W/2,22);c.save();c.translate(17,H/2);c.rotate(-Math.PI/2);c.fillText(`hàng · 1 … ${p.full_N||p.N}`,0,0);c.restore();
  $('matrixPreview').innerHTML='<table><tbody>'+p.matrix_preview.map((row,i)=>`<tr class="${(p.network_sampled?p.sample_indices[state.selected]:state.selected)===i?'selected':''}">${row.map(v=>`<td class="${v?'nonzero':''}">${v||'·'}</td>`).join('')}</tr>`).join('')+'</tbody></table>';
}
function residual(){
  if(state.problem?.graph)return networkResidual();
  const p=state.problem,n=p.n;let sum=0;
  if(p.matrix_free){const h=state.result?.history?.find(h=>h[0]===state.k);return h?(p.norm_b?h[2]:h[1]):1;}
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){const k=i*n+j;let ax=4*state.x[k];if(i>0)ax-=state.x[k-n];if(i<n-1)ax-=state.x[k+n];if(j>0)ax-=state.x[k-1];if(j<n-1)ax-=state.x[k+1];sum+=(p.b[k]-ax)**2;}
  const nr=Math.sqrt(sum);return p.norm_b?nr/p.norm_b:nr;
}
function chart(){
  const [c,W,H]=canvas('convergence'),p=state.problem;if(!p)return;
  const left=W<500?43:54,right=W-12,top=16,bottom=H-43;
  let maxK=state.results.length?Math.max(1,...state.results.map(r=>r.iterations)):10;
  const target=p.norm_b?Math.max(state.data?.config.rtol||+$('rtol').value,(state.data?.config.atol||1e-12)/p.norm_b):1e-12;
  let maxLog=0,minLog=Math.floor(Math.log10(target))-1;
  for(const r of state.results)for(const h of r.history){const v=p.norm_b?h[2]:h[1];if(v>0){maxLog=Math.max(maxLog,Math.ceil(Math.log10(v)));}}
  const X=k=>left+(right-left)*k/maxK,Y=v=>top+(bottom-top)*(maxLog-Math.log10(Math.max(v,10**minLog)))/(maxLog-minLog);
  c.font=`${W<500?10:11}px GoogleSansFlex, Segoe UI`;c.textBaseline='middle';
  const step=Math.max(1,Math.ceil((maxLog-minLog)/5));
  for(let l=maxLog;l>=minLog;l-=step){const y=Y(10**l);c.strokeStyle='#e9edf1';c.lineWidth=1;c.setLineDash([]);c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();c.fillStyle='#727982';c.textAlign='right';c.fillText(`10${sub(l)}`.replace(/[₀₁₂₃₄₅₆₇₈₉₋]/g,s=>'⁰¹²³⁴⁵⁶⁷⁸⁹⁻'['₀₁₂₃₄₅₆₇₈₉₋'.indexOf(s)]),left-12,y);}
  c.textAlign='center';for(let t=0;t<=4;t++){const k=Math.round(maxK*t/4);c.fillText(String(k),X(k),bottom+23);}
  c.textAlign='right';c.fillText('bước',right,bottom+34);
  c.setLineDash([6,5]);c.strokeStyle='#727982';c.beginPath();c.moveTo(left,Y(target));c.lineTo(right,Y(target));c.stroke();c.fillStyle='#727982';c.textAlign='left';c.fillText('ngưỡng dừng',left+8,Y(target)-10);
  state.results.forEach((r,idx)=>{
    c.setLineDash(r===state.result?[]:[3+idx*3,4]);c.strokeStyle=r===state.result?'#1f6fc0':'#b9c0c7';c.lineWidth=r===state.result?3:2;c.beginPath();
    const stride=Math.max(1,Math.ceil(r.history.length/2000));
    r.history.forEach((h,i)=>{if(i%stride!==0&&i!==r.history.length-1)return;const xx=X(h[0]),yy=Y(p.norm_b?h[2]:h[1]);if(i===0)c.moveTo(xx,yy);else c.lineTo(xx,yy);});c.stroke();
  });
  c.setLineDash([]);
  if(state.result){c.strokeStyle='#1f6fc0';c.lineWidth=1;c.beginPath();c.moveTo(X(state.k),top);c.lineTo(X(state.k),bottom);c.stroke();const v=residual();c.fillStyle='#1f6fc0';c.beginPath();c.arc(X(state.k),Y(v),4,0,Math.PI*2);c.fill();}
}
function comparison(){
  if(!state.results.length)return;
  $('comparisonContent').className='';
  $('comparisonContent').innerHTML=`<div class="comparison-scroll"><table class="compare-table"><thead><tr><th>PHƯƠNG PHÁP</th><th>ω</th><th>BƯỚC</th><th>LƯỢT QUÉT</th><th>TÍNH THẬT</th><th>PHẦN DƯ</th><th>KẾT QUẢ</th></tr></thead><tbody>${state.results.map(r=>`<tr class="${r===state.result?'selected':''}"><td><button data-result="${r.method}">${names[r.method]}</button></td><td>${['sor','ssor'].includes(r.method)?fmt(r.omega,3):'—'}</td><td>${r.iterations}</td><td>${r.sweeps}</td><td>${fmt(r.compute_ms,2)} ms</td><td>${sci(state.problem.norm_b?r.relative_residual:r.residual)}</td><td>${statusName(r.status)}</td></tr>`).join('')}</tbody></table></div><div class="compare-explainer">${state.results.length===1?'Mới có một phương pháp. Chạy so sánh để có đủ bốn kết quả.':'Cả bốn dùng cùng bài toán, x₀ và ngưỡng dừng. SOR và SSOR dùng cùng ω bạn đã nhập.'}<br>Thời gian đo một lần trên máy này, phụ thuộc cách triển khai; không phải bảng xếp hạng hiệu năng tổng quát. Bấm tên phương pháp để phát lại.</div>`;
  document.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>{selectResult(b.dataset.result);comparison();setTab('plate');});
}
function render(){
  if(!state.problem)return;
  fitChart();
  if(state.tab==='plate')plate();if(state.tab==='matrix')matrix();inspector();chart();
  const partial=state.sequence[state.index]?.kind==='node';
  $('currentIteration').textContent=partial?`${state.k} · đang ghi`:String(state.k);
  $('residualTitle').textContent=partial?'Phần dư khi đang ghi nút · chưa xong bước.':'Đã thỏa hệ phương trình tới đâu?';
  $('currentResidual').textContent=sci(residual());
  if(state.data?.reference?.x){let err=0,norm=0;state.data.reference.x.forEach((v,i)=>{err+=(state.x[i]-v)**2;norm+=v*v;});$('referenceError').textContent=sci(Math.sqrt(err/(norm||1)));}
}
function tick(t){
  if(state.playing){const dt=1000/(2**+$('speed').value);if(t-state.lastTime>=dt){const steps=Math.min(10,Math.max(1,Math.floor((t-state.lastTime)/dt)));state.index=Math.min(state.sequence.length-1,state.index+steps);state.lastTime=t;applyFrame();if(state.index>=state.sequence.length-1)pause();}}
  requestAnimationFrame(tick);
}
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
for(const id of ['preset','n','top','bottom','left','right','source','strength','method','omega','rtol','maxiter','initial','timeBudget'])$(id).addEventListener('change',()=>{if(id==='n')$('nRange').value=$('n').value;changed();});
$('nRange').addEventListener('input',()=>{$('n').value=$('nRange').value;changed();});
document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{$('n').value=b.dataset.n;$('nRange').value=b.dataset.n;changed();});
$('suggestOmega').onclick=()=>{$('omega').value=(2/(1+Math.sin(Math.PI/(+$('n').value+1)))).toFixed(6);changed();};
$('run').onclick=()=>run(false);$('compare').onclick=()=>run(true);
$('cancel').onclick=async()=>{if(state.job){$('cancel').disabled=true;$('jobStatus').textContent='Đang dừng…';try{await api(`/api/jobs/${state.job}/cancel`,{});}catch(e){error(e.message);}}};
$('play').onclick=()=>{if(!state.sequence.length)return;if(state.playing){pause();return;}if(state.index>=state.sequence.length-1){state.index=0;applyFrame();}state.playing=true;state.lastTime=performance.now();$('play').textContent='Ⅱ';};
$('next').onclick=()=>{pause();state.index=Math.min(state.sequence.length-1,state.index+1);applyFrame();};
$('rewind').onclick=()=>{pause();state.index=0;applyFrame();};
$('scrub').oninput=()=>{pause();state.index=+$('scrub').value;applyFrame();};
$('speed').oninput=()=>{controls();setPace();};$('slowSolve').onchange=setPace;$('playMode').onchange=()=>{controls();buildSequence();};$('showValues').onchange=plate;
$('inspectRow').onclick=async()=>{
  if(!$('rowIndex').checkValidity()){error('Chỉ số hàng không hợp lệ.');return;}
  if(state.problem.network_sampled){
    try{const row=await api('/api/row',{...state.config,index:+$('rowIndex').value-1});
      $('selectedEquation').innerHTML=networkEquation(row);
      $('rhsExplanation').textContent=`Hàng gốc ${row.index+1}: hệ số theo các liên kết thật. Mẫu hình không chứa tất cả nút.`;
      $('csrLabel').textContent=`HÀNG GỐC ${row.index+1} · SINH TỪ KẾT NỐI`;
      $('csrRow').textContent=`Cột 0-based: [${row.columns.join(', ')}]; hệ số: [${row.values.map(v=>sci(v)).join('; ')}]. Không cấp phát CSR.`;
    }catch(e){error(e.message);}return;
  }
  if(state.problem.matrix_free){
    try{const row=await api('/api/row',{...state.config,index:+$('rowIndex').value-1});
      $('selectedEquation').innerHTML=`<math><mn>4</mn>${variable(row.index+1)}${row.columns.filter(c=>c!==row.index).map(c=>`<mo>−</mo>${variable(c+1)}`).join('')}<mo>=</mo><mn>${fmt(row.rhs,6)}</mn></math>`;
      $('rhsExplanation').textContent=`Hàng gốc ${row.index+1} ↔ i=${row.i}, j=${row.j}. Sinh trực tiếp từ stencil, không dựng A.`;
    }catch(e){error(e.message);}return;
  }
  state.selected=+$('rowIndex').value-1;state.traceUpdate=null;render();
};
$('plate').onclick=e=>{if(!state.problem)return;if(state.problem.graph){networkClick(e);return;}const rect=$('plate').getBoundingClientRect(),xx=(e.clientX-rect.left)*840/rect.width,yy=(e.clientY-rect.top)*820/rect.height,n=state.problem.n,cell=690/(n+2);const j=Math.floor((xx-76)/cell)-1,i=Math.floor((yy-76)/cell)-1;if(i>=0&&i<n&&j>=0&&j<n){state.selected=i*n+j;state.traceUpdate=null;render();}};
$('sparsity').onclick=e=>{if(!state.problem)return;const rect=$('sparsity').getBoundingClientRect(),y=(e.clientY-rect.top)*650/rect.height;let m=Math.floor((y-38)/574*state.problem.N);if(state.problem.network_sampled){const target=(y-38)/574*state.problem.full_N;m=state.problem.sample_indices.reduce((best,v,i)=>Math.abs(v-target)<Math.abs(state.problem.sample_indices[best]-target)?i:best,0);}if(m>=0&&m<state.problem.N){state.selected=m;state.traceUpdate=null;render();}};
$('downloadMatrix').onclick=async()=>{try{const data=await api('/api/matrix',state.config);const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);const n=state.problem.full_n||state.problem.n;a.download=state.problem.graph?`${state.config.model}-${state.problem.full_N||state.problem.N}-${state.problem.matrix_free?'implicit':'csr'}.json`:`poisson-${n}x${n}-${state.problem.matrix_free?'stencil':'csr'}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(e){error(e.message);}};
window.addEventListener('resize',()=>requestAnimationFrame(render));
$('toggleSettings').onclick=()=>{
  const collapsed=document.querySelector('.workspace').classList.toggle('settings-collapsed');
  $('toggleSettings').setAttribute('aria-expanded',String(!collapsed));
  $('toggleSettings').textContent=collapsed?'Hiện cài đặt':'Ẩn cài đặt';
  requestAnimationFrame(render);
};
$('convergencePanel').addEventListener('toggle',()=>requestAnimationFrame(render));
initNetworks();controls();preview();requestAnimationFrame(tick);

async function setPace(){
  if(state.job){try{await api(`/api/jobs/${state.job}/pace`,{rate:$('slowSolve').checked?2**+$('speed').value:0});}catch(e){error(e.message);}}
}
function largeInspector(){
  const p=state.problem,n=p.full_n,ri=Math.floor(state.selected/p.n),cj=state.selected%p.n;
  const i=p.sample_indices[ri],j=p.sample_indices[cj],m=i*n+j,cols=[];
  if(i>0)cols.push(m-n);if(j>0)cols.push(m-1);cols.push(m);if(j<n-1)cols.push(m+1);if(i<n-1)cols.push(m+n);
  const rhs=p.b[state.selected];
  $('nodeName').textContent=`u(${i+1}, ${j+1}) ↔ x${sub(m+1)}`;
  $('nodeValue').textContent=fmt(state.x[state.selected]);$('stencil').replaceChildren();
  const equation=`<math><mn>4</mn>${variable(m+1)}${cols.filter(c=>c!==m).map(c=>`<mo>−</mo>${variable(c+1)}`).join('')}<mo>=</mo><mn>${fmt(rhs,5)}</mn></math>`;
  $('selectedEquation').innerHTML=equation;$('nodeEquation').textContent='Stencil trên toàn bộ lưới gốc';
  $('updateDetail').textContent=`Ảnh lấy mẫu ${p.n} × ${p.n} từ lưới ${n.toLocaleString('vi-VN')} × ${n.toLocaleString('vi-VN')}. Những ô ảnh kề nhau không phải láng giềng thật. Phần dư tính trên toàn bộ ${p.full_N.toLocaleString('vi-VN')} ẩn.`;
  $('rhsExplanation').textContent=`Điểm gốc i=${i+1}, j=${j+1}; b=${sci(rhs)}. Không dựng hoặc giải trực tiếp toàn bộ A ở chế độ này.`;
  $('xVector').textContent='Mẫu x: [ '+state.x.slice(0,8).map(v=>fmt(v,3)).join('; ')+'; … ]';
  $('bVector').textContent='Mẫu b: [ '+p.b.slice(0,8).map(v=>fmt(v,3)).join('; ')+'; … ]';
  $('csrLabel').textContent=`HÀNG GỐC ${m+1} · SINH TỪ STENCIL`;
  $('csrRow').textContent=`Cột (0-based): [${cols.join(', ')}]; hệ số: [${cols.map(c=>c===m?4:-1).join(', ')}]. Không cấp phát CSR.`;
}
function fitPlate(){
  const canvas=$('plate');
  const intrinsicHeight=state.problem?.network_sampled?500:820;
  if(canvas.height!==intrinsicHeight)canvas.height=intrinsicHeight;
  if(matchMedia('(min-width:1000px) and (min-height:650px)').matches){
    const figure=canvas.parentElement;
    const freeHeight=Math.max(30,figure.clientHeight-figure.querySelector('.legend').offsetHeight-figure.querySelector('.caption').offsetHeight-14);
    const scale=Math.min(figure.clientWidth/840,freeHeight/intrinsicHeight);
    canvas.style.width=`${840*scale}px`;canvas.style.height=`${intrinsicHeight*scale}px`;
  }else{canvas.style.width='';canvas.style.height='';}
}
function fitChart(){
  const lab=document.querySelector('.lab'),panel=document.querySelector('.convergence');
  const side=matchMedia('(min-width:1000px) and (min-height:650px)').matches&&state.tab==='plate'&&$('convergencePanel').open;
  lab.classList.toggle('side-chart',side);
  if(side){
    const box=document.querySelector('.inspector').getBoundingClientRect(),base=lab.getBoundingClientRect();
    panel.style.left=`${box.left-base.left}px`;panel.style.top=`${box.top-base.top}px`;
    panel.style.width=`${box.width}px`;panel.style.height=`${box.height}px`;
  }else{panel.style.left='';panel.style.top='';panel.style.width='';panel.style.height='';}
}
new ResizeObserver(()=>{if(state.tab==='plate')render();}).observe(document.querySelector('.plate-layout'));
