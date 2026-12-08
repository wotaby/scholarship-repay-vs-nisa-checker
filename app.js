(function () {
  var KEY = 'bl035_scholarship_checker_v1';
  var ids = ['type','rate','balance','years','guarantee','mode','lump','monthly','yield','account','cash','expense','emergencyMonths'];
  var DEF = {type:'2',rate:'3.000',balance:'3000000',years:'15',guarantee:'jinteki',mode:'lump',lump:'500000',monthly:'10000',yield:'4.0',account:'nisa',cash:'',expense:'',emergencyMonths:'3'};
  var RATES = {'1':'0.000','2':'3.000','3':'3.322'};
  function $(id){return document.getElementById(id);}
  function yen(n){return isFinite(n)?Math.round(n).toLocaleString('ja-JP')+'円':'—';}
  function save(){try{var o={};ids.forEach(function(i){o[i]=$(i).value;});localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}}
  function load(){var o=DEF;try{var r=localStorage.getItem(KEY);if(r)o=Object.assign({},DEF,JSON.parse(r));}catch(e){}ids.forEach(function(i){$(i).value=o[i];});}
  function render(){
    var v={};ids.forEach(function(i){v[i]=$(i).value;});
    $('lumpw').hidden=v.mode!=='lump';$('monthlyw').hidden=v.mode!=='monthly';
    var o=Calc.compute(v);
    $('badge').textContent=o.badge;
    var e=$('emerg');
    if(o.emergency&&!o.emergency.ok){e.hidden=false;e.textContent='生活防衛資金が不足しています：'+o.emergency.months+'ヶ月分='+yen(o.emergency.required)+'に対し、残り'+yen(o.emergency.shortage)+'不足（参考目安）';}else{e.hidden=true;e.textContent='';}
    $('alerts').innerHTML='';o.alerts.forEach(function(a){var d=document.createElement('div');d.className='alert';d.textContent=a;$('alerts').appendChild(d);});
    $('notes').innerHTML='';o.notes.forEach(function(a){var l=document.createElement('li');l.textContent=a;$('notes').appendChild(l);});
    var show=o.valid;
    $('rM').textContent=show?yen(o.M):'—';$('rShort').textContent=show?o.shortened+'ヶ月':'—';
    $('rSaved').textContent=show?yen(o.saved):'—';$('rA').textContent=show?yen(o.netA):'—';
    $('rB').textContent=show?yen(o.netB):'—';$('rD').textContent=show?yen(o.diff):'—';
    $('rBE').textContent=show?o.breakEven.toFixed(2)+'%':'—';
  }
  $('type').addEventListener('change',function(){$('rate').value=RATES[$('type').value];save();render();});
  ids.forEach(function(i){$(i).addEventListener('input',function(){save();render();});$(i).addEventListener('change',function(){save();render();});});
  $('reset').addEventListener('click',function(){try{localStorage.removeItem(KEY);}catch(e){}ids.forEach(function(i){$(i).value=DEF[i];});render();});
  load();render();
})();
