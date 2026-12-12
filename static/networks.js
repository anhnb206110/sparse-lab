/* The network models share the numerical timeline and sparse inspector. */
function networkConfig(){return {model:$('model').value,node_count:+$('nodeCount').value,stiffness:+$('stiffness').value,force:+$('force').value,load_node:+$('loadNode').value,resistance:+$('resistance').value,voltage:+$('voltage').value,cross_link:$('crossLink').checked};}
function configureNetworks(){
  const model=$('model').value,graph=model!=='poisson',springs=model==='springs';
  for(const id of ['gridSettings','boundarySettings'])$(id).classList.toggle('hidden',graph);
  $('networkSettings').classList.toggle('hidden',!graph);
  $('springSettings').classList.toggle('hidden',!springs);$('resistorSettings').classList.toggle('hidden',springs);
  $('loadNode').max=$('nodeCount').value;
  if(+$('loadNode').value>+$('nodeCount').value)$('loadNode').value=$('nodeCount').value;
  $('networkHelp').textContent=springs?'Hai đầu neo u = 0. Độ cứng xen kẽ k và 0,6k; liên kết chéo có độ cứng 0,4k. Tìm cân bằng tĩnh, không mô phỏng dao động.':'Nguồn V và đất 0 V là hai nút đã biết. Điện trở nối tiếp xen kẽ R và R/0,6; có thể thêm các nhánh chéo.';
  document.querySelector('.hero .eyebrow').textContent='BA BÀI TOÁN. BỐN CÁCH TIẾN TỚI NGHIỆM.';
  document.querySelector('.hero h1').innerHTML=springs?'Lực tác dụng.<br><span>Tìm vị trí cân bằng.</span>':graph?'Mạng đã nối.<br><span>Tìm điện thế từng nút.</span>':'Nhiệt độ chưa biết.<br><span>Tìm bằng từng bước lặp.</span>';
  document.querySelector('.hero p').textContent=springs?'Thay lực và độ cứng, rồi xem từng bước lặp điều chỉnh chuyển vị của các nút.':graph?'Thay điện trở, điện áp nguồn và kết nối; theo dõi điện thế cùng dòng điện trên từng nhánh.':'Đặt điều kiện biên, chia lưới và quan sát cách mỗi phương pháp giải cùng một hệ thưa.';
  document.querySelector('[data-tab=plate]').textContent=springs?'Chuỗi lò xo':graph?'Mạng điện trở':'Tấm nhiệt';
  $('suggestOmega').classList.toggle('hidden',graph);
  $('omegaControls').querySelector('.help').textContent=graph?'0 < ω < 2. Hệ SPD đã neo; công thức ω tối ưu của lưới Poisson không áp dụng cho mạng này.':'0 < ω < 2. Gợi ý lý thuyết cho SOR trên lưới này, không phải tối ưu SSOR.';
}
function networkInfo(){
  const p=state.problem,graph=!!p.graph,springs=p.model==='springs';
  $('poissonDerivation').classList.toggle('hidden',graph);$('networkDerivation').classList.toggle('hidden',!graph);
  $('metricH').previousElementSibling.textContent=graph?'LIÊN KẾT VẬT LÝ':'KHOẢNG LƯỚI h';
  $('systemConvention').textContent=graph?'Mỗi nút tự do tương ứng một hàng/cột. Giá trị ở điểm neo hoặc nguồn/đất đã được chuyển sang vế phải.':'Hàng i = 1 nằm sát mép trên; đánh số từ trái sang phải, rồi từ trên xuống. Ma trận đã nhân h² nên đường chéo bằng 4.';
  $('xMeaning').textContent=graph?(springs?'u · CHUYỂN VỊ CÁC NÚT (m)':'V · ĐIỆN THẾ CÁC NÚT (V)'):'x · CÁC ẨN THEO HÀNG';
  $('bMeaning').textContent=graph?(springs?'F · LỰC TÁC DỤNG (N)':'b · ĐÓNG GÓP NGUỒN ĐIỆN'):'b · NGUỒN × h² + BIÊN';
  $('matrixPreview').nextElementSibling.textContent=graph?(springs?'Kii cộng các độ cứng nối nút i; Kij = −kij nếu hai nút nối nhau.':'Gii cộng các độ dẫn nối nút i; Gij = −1/Rij nếu hai nút nối nhau.'):'4 ở đường chéo, −1 nối hai điểm trong kề nhau. Các vị trí còn lại bằng 0.';
  if(!graph)return;
  $('unit').textContent=p.unit;$('metricH').textContent=p.edge_count.toLocaleString('vi-VN');
  if(p.network_sampled){
    $('capacityHint').textContent=`${p.full_N.toLocaleString('vi-VN')} ẩn thật · hiển thị ${p.N} điểm mẫu. Bộ đệm float64 tối đa khoảng ${bytes(p.working_bytes)}; không dựng toàn bộ A.`;
    $('matrixStats').innerHTML=`Ma trận ${p.full_N.toLocaleString('vi-VN')} × ${p.full_N.toLocaleString('vi-VN')}<br>${p.nnz.toLocaleString('vi-VN')} hệ số khác 0<br>Nếu dựng CSR: ${bytes(p.csr_bytes)}<br>Đang tính kết nối ngầm · không cấp phát A`;
    $('downloadMatrix').textContent='Tải mô tả mạng (.json)';
    $('systemConvention').textContent='Chỉ số trong phương trình là chỉ số nút gốc; mỗi điểm trên hình là một mẫu của nghiệm toàn hệ. Các điểm ảnh kề nhau không phải liên kết vật lý.';
  }else{
  $('capacityHint').textContent=`${p.N} ẩn ${springs?'chuyển vị':'điện thế'} · ${p.edge_count} liên kết · 2 nút đã biết.`;
  $('matrixStats').innerHTML=`Mật độ: <b>${fmt(100*p.density,2)}%</b><br>CSR thực tế: ${bytes(p.csr_bytes)}<br>Nếu lưu đặc: ${bytes(p.dense_bytes)}<br>${p.nnz} hệ số khác 0 · trọng số theo từng liên kết`;
  }
  $('networkDerivation').innerHTML=`<div><span class="step-label">${springs?'CÂN BẰNG LỰC':'ĐỊNH LUẬT KIRCHHOFF TẠI NÚT'}</span><math display="block"><munder><mo>∑</mo><mi>j</mi></munder><msub><mi>${springs?'k':'g'}</mi><mrow><mi>i</mi><mi>j</mi></mrow></msub><mo>(</mo><msub><mi>${springs?'u':'V'}</mi><mi>i</mi></msub><mo>−</mo><msub><mi>${springs?'u':'V'}</mi><mi>j</mi></msub><mo>)</mo><mo>=</mo>${springs?'<msub><mi>F</mi><mi>i</mi></msub>':'<mn>0</mn>'}</math></div><div><span class="step-label">HỆ TUYẾN TÍNH</span><math display="block"><mi>${springs?'K':'G'}</mi><mi>${springs?'u':'V'}</mi><mo>=</mo><mi>${springs?'F':'b'}</mi></math><p class="caption">${springs?'Lò xo chỉ truyền lực giữa hai điểm được nối. Điểm neo giữ chuyển vị bằng 0.':'gij = 1/Rij là độ dẫn. Điện thế nguồn/đất đã biết; các điện thế còn lại là ẩn.'}</p></div>`;
}
function networkEquation(row){
  return `<math>${row.columns.map((col,j)=>`${j?`<mo>${row.values[j]<0?'−':'+'}</mo>`:row.values[j]<0?'<mo>−</mo>':''}<mn>${fmt(Math.abs(row.values[j]),4)}</mn>${variable(col+1)}`).join('')}<mo>=</mo><mn>${fmt(row.rhs,4)}</mn></math>`;
}
function networkInspector(){
  if(state.problem.network_sampled){sampledNetworkInspector();return;}
  const p=state.problem,m=state.selected,row=p.rows[m],springs=p.model==='springs';
  $('nodeName').textContent=`${springs?'u':'V'}${sub(m+1)} ↔ x${sub(m+1)}`;$('nodeValue').textContent=fmt(state.x[m],4);$('rowIndex').value=m+1;
  $('stencil').replaceChildren();
  $('nodeEquation').innerHTML=networkEquation(row);$('selectedEquation').innerHTML=networkEquation(row);
  $('rhsExplanation').textContent=`Nút ${m+1}: tổng ${springs?'lực đàn hồi':'dòng điện ra'} cân bằng ${springs?'lực tác dụng':'dòng cấp ngoài (0)'}; các nút đã biết đóng góp vào b = ${fmt(row.rhs,4)}.`;
  const links=p.edges.filter(e=>e.a===m||e.b===m);
  const details=links.map(e=>{const other=e.a===m?e.b:e.a,v=other<p.N?state.x[other]:p.fixed[other],flow=e.weight*(state.x[m]-v);return `${other<p.N?`Nút ${other+1}`:springs?'Neo':other===p.N?'Nguồn':'Đất'}: ${springs?'k':'g'}=${fmt(e.weight,3)}, ${springs?'k(uᵢ−uⱼ)':'Iᵢ→ⱼ'}=${fmt(flow,4)} ${springs?'N':'A'}`;});
  const trace=state.traceUpdate;
  $('updateDetail').innerHTML=(trace?`Cũ ${fmt(trace.old,4)} · đề xuất <strong>${fmt(trace.raw,4)}</strong> · mới <strong>${fmt(trace.new,4)}</strong><br>`:'')+details.join('<br>');
  $('xVector').textContent='[ '+state.x.slice(0,12).map(v=>fmt(v,4)).join('; ')+(p.N>12?'; …':'')+' ]ᵀ';
  $('bVector').textContent='[ '+p.b.slice(0,12).map(v=>fmt(v,4)).join('; ')+(p.N>12?'; …':'')+' ]ᵀ';
  $('csrLabel').textContent=`HÀNG NÚT ${m+1} / CSR`;
  $('csrRow').textContent=`indptr = [${row.pointer.join(', ')}]; indices = [${row.columns.join(', ')}]; data = [${row.values.map(v=>fmt(v,4)).join('; ')}]`;
}
function networkResidual(){
  const p=state.problem;let sum=0;
  if(p.network_sampled){
    const h=state.result?.history?.find(h=>h[0]===state.k);
    if(h)return p.norm_b?h[2]:h[1];
    const initial=state.x[0]||0,w=p.weight,spring=p.model==='springs',load=p.load_node;
    const r0=(spring&&load===0?state.config.force:!spring?w*state.config.voltage:0)-w*initial;
    const rn=(spring&&load===p.full_N-1?state.config.force:0)-w*initial;
    const n2=r0*r0+rn*rn+(spring&&load>0&&load<p.full_N-1?state.config.force**2:0);
    return Math.sqrt(n2)/(p.norm_b||1);
  }
  p.rows.forEach(row=>{let ax=0;row.columns.forEach((j,k)=>ax+=row.values[k]*state.x[j]);sum+=(row.rhs-ax)**2;});
  return Math.sqrt(sum)/(p.norm_b||1);
}
function graphArrow(c,x,y,xx,yy,stroke='#1f6fc0'){
  c.strokeStyle=stroke;c.fillStyle=stroke;c.lineWidth=2;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();const a=Math.atan2(yy-y,xx-x);c.beginPath();c.moveTo(xx,yy);c.lineTo(xx-10*Math.cos(a-.45),yy-10*Math.sin(a-.45));c.lineTo(xx-10*Math.cos(a+.45),yy-10*Math.sin(a+.45));c.closePath();c.fill();
}
function drawNetwork(){
  if(state.problem.network_sampled){drawSampledNetwork();return;}
  fitPlate();const [c,W,H]=canvas('plate'),p=state.problem,springs=p.model==='springs';
  const values=[...state.x,p.fixed[p.N],p.fixed[p.N+1]],positions=p.positions.map(v=>({...v}));
  const span=Math.max(1e-10,...values.map(Math.abs),...(state.data?.reference?.x||[]).map(Math.abs),springs?Math.abs(state.config.force/state.config.stiffness)*p.N/4:0);
  const gain=span<1e-8?1:Math.min(75,650/(p.N+1)*.42)/span;
  if(springs)for(let i=0;i<p.N;i++)positions[i].x+=state.x[i]*gain;
  state.graphPositions=positions;
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#727982';c.font='24px GoogleSansFlex, Segoe UI';
  c.fillText(springs?'Vị trí hiển thị được co giãn để quan sát chuyển vị':'Màu nút: điện thế · mũi tên: chiều dòng điện',W/2,30);
  for(const e of p.edges){
    const a=positions[e.a],b=positions[e.b],selected=e.a===state.selected||e.b===state.selected;
    c.strokeStyle=selected?'#1f6fc0':'#b9c0c7';c.lineWidth=selected?3:2;c.beginPath();
    if(springs){
      const extra=e.a===0&&e.b===p.N-1&&p.N>2;
      const y=extra?490:a.y;
      c.moveTo(a.x,a.y);if(extra)c.lineTo(a.x,y);
      for(let j=0;j<=16;j++){const x=a.x+(b.x-a.x)*j/16;c.lineTo(x,y+(j===0||j===16?0:(j%2?9:-9)));}
      if(extra)c.lineTo(b.x,b.y);
    }else{
      c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
    }
    c.stroke();
    if(!springs){
      const flow=e.weight*(values[e.a]-values[e.b]);
      if(Math.abs(flow)>1e-9){const sign=Math.sign(flow),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
        graphArrow(c,mx-sign*dx/len*13,my-sign*dy/len*13,mx+sign*dx/len*13,my+sign*dy/len*13,selected?'#1f6fc0':'#727982');}
    }
  }
  positions.forEach((pos,i)=>{
    const fixed=i>=p.N,r=fixed?18:p.N<=16?19:10;
    if(springs&&fixed){c.fillStyle='#dce1e6';c.fillRect(pos.x-9,315,18,90);}
    else{c.beginPath();c.arc(pos.x,pos.y,r,0,Math.PI*2);c.fillStyle=color(values[i]);c.fill();c.strokeStyle=i===state.selected?'#202124':'white';c.lineWidth=i===state.selected?4:2;c.stroke();
      if(p.N<=16||i===state.selected){c.fillStyle=heatTextColor(values[i]);c.font='17px GoogleSansFlex, Segoe UI';c.fillText(fixed?'●':String(i+1),pos.x,pos.y);}}
    if((p.N<=16&&$('showValues').checked)||i===state.selected||fixed){c.fillStyle='#202124';c.font='21px GoogleSansFlex, Segoe UI';c.fillText(fixed?(springs?'Neo · 0 m':i===p.N?`Nguồn · ${fmt(values[i],1)} V`:'Đất · 0 V'):`${fmt(values[i],springs?2:3)} ${p.unit}`,pos.x,pos.y+(springs?(fixed?75:i%2?40:70):35));}
  });
  if(springs){
    const load=positions[p.load_node],F=state.config.force;
    if(F)graphArrow(c,load.x,270,load.x+Math.sign(F)*60,270);
    c.fillStyle='#1f6fc0';c.font='23px GoogleSansFlex, Segoe UI';c.fillText(`F = ${fmt(F,1)} N`,load.x,235);
    c.fillStyle='#727982';c.font='23px GoogleSansFlex, Segoe UI';c.fillText('Dạng chuyển vị theo nút',420,580);
    c.strokeStyle='#e4e8ed';c.beginPath();c.moveTo(95,700);c.lineTo(745,700);c.stroke();
    c.strokeStyle='#1f6fc0';c.lineWidth=3;c.beginPath();
    state.x.forEach((v,i)=>{const x=p.positions[i].x,y=700-v/span*75;if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
    state.x.forEach((v,i)=>{c.fillStyle=color(v);c.beginPath();c.arc(p.positions[i].x,700-v/span*75,5,0,Math.PI*2);c.fill();});
  }
  $('scaleMin').textContent=`${fmt(state.scale[0],3)} ${p.unit}`;$('scaleMax').textContent=`${fmt(state.scale[1],3)} ${p.unit}`;
  $('plateTitle').textContent=`${springs?'Cân bằng chuỗi lò xo':'Điện thế và dòng nhánh'}${state.result?` · ${names[state.result.method]} · bước ${state.k}`:''}`;
  document.querySelector('.plate-figure .caption').textContent=springs?'Bấm một nút để xem lực và liên kết. Bước lặp tìm cân bằng, không phải thời gian dao động.':'Bấm nút xem điện thế và dòng nhánh; mũi tên tính từ ước lượng hiện tại, chưa chắc đã cân bằng dòng.';
}
function networkClick(e){
  const rect=$('plate').getBoundingClientRect(),x=(e.clientX-rect.left)*840/rect.width,y=(e.clientY-rect.top)*$('plate').height/rect.height;
  let nearest=-1,distance=45;
  state.graphPositions?.slice(0,state.problem.N).forEach((p,i)=>{const d=Math.hypot(x-p.x,y-p.y);if(d<distance){distance=d;nearest=i;}});
  if(nearest>=0){state.selected=nearest;state.traceUpdate=null;render();}
}
function initNetworks(){
  for(const id of ['model','nodeCount','stiffness','force','loadNode','resistance','voltage','crossLink'])$(id).addEventListener('change',changed);
  document.querySelectorAll('[data-nodes]').forEach(b=>b.onclick=()=>{$('nodeCount').value=b.dataset.nodes;changed();});
  $('centerLoad').onclick=()=>{$('loadNode').value=Math.ceil(+$('nodeCount').value/2);changed();};
}
function methodExplanation(method){
  if($('model').value==='poisson')return notes[method];
  return {jacobi:'Mỗi nút đọc giá trị đầu bước của các nút được nối. Chia tổng có trọng số cho hệ số đường chéo của chính nút đó.',gs:'Quét theo chỉ số nút tăng dần; dùng ngay giá trị mới của các nút đã quét.',sor:'Cùng thứ tự với Gauss–Seidel, rồi trộn giá trị cũ và đề xuất bằng ω.',ssor:'Một bước gồm lượt theo chỉ số tăng dần rồi lượt giảm dần; cả hai dùng trọng số liên kết thật.'}[method];
}
function sampledNetworkInspector(){
  const p=state.problem,m=state.selected,row=p.rows[m],original=row.index;
  $('nodeName').textContent=`${p.model==='springs'?'u':'V'}(${(original+1).toLocaleString('vi-VN')})`;
  $('nodeValue').textContent=fmt(state.x[m],5);$('rowIndex').value=original+1;$('stencil').replaceChildren();
  $('nodeEquation').innerHTML=networkEquation(row);$('selectedEquation').innerHTML=networkEquation(row);
  $('rhsExplanation').textContent=`Nút gốc ${original+1}. Hệ số là các liên kết thật, không nối các điểm mẫu trên hình với nhau.`;
  $('updateDetail').textContent=`Tính trên ${p.full_N.toLocaleString('vi-VN')} ẩn; hình có ${p.N} điểm mẫu. Phần dư kiểm toàn hệ. Không suy ra dòng/lực ở nhánh có nút chưa được truyền lên hình.`;
  $('xVector').textContent='Mẫu x: [ '+state.x.slice(0,8).map(v=>fmt(v,4)).join('; ')+'; … ]';
  $('bVector').textContent='Mẫu b: [ '+p.b.slice(0,8).map(v=>sci(v)).join('; ')+'; … ]';
  $('csrLabel').textContent=`HÀNG GỐC ${original+1} · KẾT NỐI NGẦM`;
  $('csrRow').textContent=`Cột 0-based: [${row.columns.join(', ')}]; hệ số: [${row.values.map(v=>sci(v)).join('; ')}]. Không cấp phát CSR.`;
}
function drawSampledNetwork(){
  fitPlate();const [c,W,H]=canvas('plate'),p=state.problem,left=100,right=755,top=120,bottom=365;
  const lo=state.scale[0],hi=state.scale[1],X=i=>left+(right-left)*i/(p.full_N-1),Y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo||1);
  c.font='23px GoogleSansFlex, Segoe UI';c.fillStyle='#727982';c.textAlign='center';c.fillText(`${p.full_N.toLocaleString('vi-VN')} ẩn · ${p.N} điểm mẫu của nghiệm`,420,45);
  c.font='20px GoogleSansFlex, Segoe UI';
  for(let i=0;i<=4;i++){
    const v=lo+(hi-lo)*i/4,y=Y(v);c.strokeStyle='#e4e8ed';c.lineWidth=1;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();c.fillStyle='#727982';c.textAlign='right';c.fillText(fmt(v,3),left-12,y);
  }
  c.textAlign='center';for(let i=0;i<=4;i++){const id=Math.round((p.full_N-1)*i/4);c.fillText((id+1).toLocaleString('vi-VN'),X(id),bottom+40);}
  c.fillText('Chỉ số nút gốc',420,bottom+85);
  state.graphPositions=p.sample_indices.map((index,i)=>({x:X(index),y:Y(state.x[i])}));
  state.graphPositions.forEach((pos,i)=>{c.beginPath();c.arc(pos.x,pos.y,i===state.selected?10:5,0,Math.PI*2);c.fillStyle=color(state.x[i]);c.fill();if(i===state.selected){c.strokeStyle='#202124';c.lineWidth=3;c.stroke();}});
  c.fillStyle='#202124';c.font='22px GoogleSansFlex, Segoe UI';c.fillText(`Nút ${p.sample_indices[state.selected]+1}: ${fmt(state.x[state.selected],5)} ${p.unit}`,420,85);
  $('plateTitle').textContent=`${p.model==='springs'?'Chuyển vị':'Điện thế'} · ${state.result?names[state.result.method]+' · bước '+state.k:'chưa chạy'}`;
  $('scaleMin').textContent=`${fmt(lo,3)} ${p.unit}`;$('scaleMax').textContent=`${fmt(hi,3)} ${p.unit}`;
  document.querySelector('.plate-figure .caption').textContent='Chỉ các chấm là giá trị lấy mẫu. Không dựng mạng nhỏ thay thế; cập nhật và phần dư đều tính toàn hệ.';
}
