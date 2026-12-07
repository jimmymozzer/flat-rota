const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const db = { names:['Jimmy','Euan'], ticks:{}, custom:[] }; let shop = [];
  const ctx = await b.newContext({ viewport:{width:390,height:844} });
  await ctx.route('https://krpkuwjptablxyoukrkv.supabase.co/**', r => { const fn=r.request().url().split('/rpc/')[1]; const body=r.request().postDataJSON()||{};
    if(fn==='rota_shop_list') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(shop)});
    if(fn==='rota_shop_add') shop.push({id:body.p_id,name:body.p_name,added_by:body.p_by,got_by:null,got_at:null,cleared_at:null,at:new Date().toISOString()});
    if(fn==='rota_shop_got') shop=shop.map(x=>x.id===body.p_id?{...x,got_by:body.p_got?body.p_by:null,got_at:body.p_got?new Date().toISOString():null}:x);
    if(fn==='rota_shop_delete') shop=shop.filter(x=>!body.p_ids.includes(x.id));
    if(fn==='rota_shop_clear') shop=shop.map(x=>body.p_ids.includes(x.id)&&x.got_at?{...x,cleared_at:new Date().toISOString()}:x);
    if(fn==='rota_state') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(db)});
    if(fn==='rota_tick'){ if(body.p_by===null) delete db.ticks[body.p_key]; else db.ticks[body.p_key]={by:body.p_by,at:new Date().toISOString()}; }
    if(fn==='rota_custom_save'){ db.custom=db.custom.filter(c=>c.id!==body.p_id); db.custom.push({id:body.p_id,week:body.p_week,name:body.p_name,owner:body.p_owner,minutes:body.p_minutes,every:body.p_every??null,turns:!!body.p_turns,until:body.p_until??null}); }
    if(fn==='rota_custom_delete'){ db.custom=db.custom.filter(c=>c.id!==body.p_id); for (const k of Object.keys(db.ticks)) if (k.includes('_c-'+body.p_id)) delete db.ticks[k]; }
    r.fulfill({status:204,body:''}); });
  const A = await ctx.newPage(); const errs=[]; A.on('pageerror', e=>errs.push(e.message));
  await A.goto('file://' + require('path').resolve(__dirname, '../app/bundle.html') + '');
  await A.getByPlaceholder('Flat code').fill('x'); await A.getByText('Open the rota').click(); await A.waitForTimeout(800);
  await A.getByText("I'm Jimmy").click();
  // tick: sheet should appear at the bottom of the viewport
  await A.getByLabel('Tick Hoover hallway').last().click(); await A.waitForTimeout(500);
  const sheet = A.locator('div.fixed.bottom-0');
  console.log('sheet visible:', await sheet.isVisible());
  await A.screenshot({path:'/tmp/sheet.png'});
  await sheet.getByRole('button',{name:'30',exact:true}).click(); await A.waitForTimeout(600);
  console.log('sheet after log:', await sheet.count(), 'dur keys:', Object.keys(db.ticks).filter(k=>k.includes('_dur_')));
  // add custom job
  await A.getByText('+ Add a one-off job').click();
  await A.getByPlaceholder('e.g. Clean behind the fridge').fill('Clean behind the fridge');
  await A.getByRole('button',{name:'Either of us'}).click();
  await A.getByRole('button',{name:'Add job'}).click(); await A.waitForTimeout(800);
  console.log('custom in db:', JSON.stringify(db.custom));
  console.log('custom row shown:', await A.getByText('Clean behind the fridge').count());
  await A.getByText('Clean behind the fridge').scrollIntoViewIfNeeded();
  await A.screenshot({path:'/tmp/custom.png'});
  await A.getByLabel('Tick Clean behind the fridge').click(); await A.waitForTimeout(500);
  await A.locator('div.fixed.bottom-0').getByRole('button',{name:'45',exact:true}).click(); await A.waitForTimeout(600);
  console.log('ticks:', Object.keys(db.ticks));
  await A.getByText('Fair share').click(); await A.waitForTimeout(300);
  console.log('fair:', await A.locator('p').filter({hasText:/more so far|Dead level/}).allTextContents());
  await A.getByText('This week',{exact:true}).first().click(); await A.waitForTimeout(300);
  await A.getByText('Clean behind the fridge').click(); await A.waitForTimeout(200);
  await A.getByText('Remove job').click(); await A.waitForTimeout(800);
  console.log('after remove custom:', db.custom.length, 'ticks:', Object.keys(db.ticks));
  // tick a job in a future week: it should move into this week, ticked, and leave that week
  await A.getByLabel('Next week').click(); await A.waitForTimeout(300);
  await A.getByLabel('Next week').click(); await A.waitForTimeout(300);
  const label = await A.locator('button[aria-label^="Tick "]').first().getAttribute('aria-label');
  const job = label.slice(5);
  const before = await A.getByLabel(label, { exact: true }).count();
  await A.getByLabel(label, { exact: true }).first().click(); await A.waitForTimeout(600);
  const early = Object.keys(db.ticks).filter(k => k.includes('_early_'));
  console.log('early job:', job, 'keys:', early);
  console.log('now on this week:', await A.getByText('This week',{exact:true}).count() > 0, 'in 2 weeks label:', await A.getByText('In 2 weeks').count());
  console.log('shows as done early:', await A.getByText(/early, was due/).count());
  await A.locator('div.fixed.bottom-0').getByRole('button',{name:'20',exact:true}).click(); await A.waitForTimeout(500);
  console.log('dur keys:', Object.keys(db.ticks).filter(k=>k.includes('_dur_')));
  await A.getByLabel('Next week').click(); await A.getByLabel('Next week').click(); await A.waitForTimeout(300);
  console.log('future week tick boxes for job before/after:', before, await A.getByLabel(label, { exact: true }).count());
  await A.getByLabel('Previous week').click(); await A.getByLabel('Previous week').click(); await A.waitForTimeout(300);
  await A.getByLabel('Untick ' + job, { exact: true }).last().click(); await A.waitForTimeout(600);
  console.log('after untick early keys:', Object.keys(db.ticks).filter(k => k.includes('_early_')));
  await A.getByLabel('Next week').click(); await A.getByLabel('Next week').click(); await A.waitForTimeout(300);
  console.log('back in future week:', await A.getByLabel(label, { exact: true }).count());
  // add a job to last week, logged as done, and put it on the rota every 2 weeks taking turns
  await A.getByRole('button',{name:'This week',exact:true}).click(); await A.waitForTimeout(200);
  for (let i=0;i<3;i++) { await A.getByLabel('Previous week').click(); await A.waitForTimeout(200); }
  await A.getByText('+ Add a job done that week').click();
  await A.getByPlaceholder('e.g. Clean behind the fridge').fill('Clean the shower drain');
  await A.getByRole('button',{name:'20',exact:true}).click();
  await A.getByText('Put it on the rota from now on').click();
  await A.getByRole('button',{name:'Fortnightly',exact:true}).click();
  console.log('next note:', await A.locator('form p').filter({hasText:'Next due'}).textContent());
  await A.screenshot({path:'/tmp/pastjob-form.png', fullPage:true});
  await A.getByRole('button',{name:'Add as done'}).click(); await A.waitForTimeout(800);
  console.log('custom rows:', JSON.stringify(db.custom));
  console.log('past tick:', Object.entries(db.ticks).filter(([k])=>k.includes('_c-')).map(([k,v])=>k+'/'+v.by));
  console.log('past week shows it done:', await A.locator('section, div').getByText('Clean the shower drain').count() > 0);
  await A.screenshot({path:'/tmp/pastjob-done.png', fullPage:true});
  await A.getByLabel('Next week').click(); await A.waitForTimeout(200);
  console.log('this week has it:', await A.getByText('Clean the shower drain').count());
  await A.getByLabel('Next week').click(); await A.waitForTimeout(300);
  console.log('next week has it:', await A.getByText('Clean the shower drain').count(), await A.locator('div', {hasText:'Clean the shower drain'}).last().textContent());
  await A.getByLabel('Next week').click(); await A.getByLabel('Next week').click(); await A.waitForTimeout(300);
  console.log('3 weeks on has it:', await A.getByText('Clean the shower drain').count(), await A.locator('div', {hasText:'Clean the shower drain'}).last().textContent());
  await A.getByLabel('Tick Clean the shower drain').click(); await A.waitForTimeout(600);
  console.log('ticked early, keys:', Object.keys(db.ticks).filter(k=>k.includes('_early_')), 'now showing:', await A.getByText(/early, was due/).count());
  await A.locator('div.fixed.bottom-0').getByRole('button',{name:'20',exact:true}).click(); await A.waitForTimeout(500);
  await A.getByText('Fair share').click(); await A.waitForTimeout(300);
  console.log('fair:', await A.locator('p').filter({hasText:/more so far|Dead level/}).allTextContents());
  await A.getByText('Setup & how-to').click(); await A.waitForTimeout(300);
  console.log('setup lists:', await A.locator('section', {hasText:'Jobs you added'}).textContent());
  await A.locator('section', {hasText:'Jobs you added'}).getByRole('button',{name:'Stop'}).click(); await A.waitForTimeout(800);
  console.log('after stop:', JSON.stringify(db.custom.map(c=>[c.name,c.every,c.until])), 'setup section gone:', await A.getByText('Jobs you added').count()===0);
  // shopping list
  await A.getByRole('button',{name:'Shopping',exact:true}).click(); await A.waitForTimeout(300);
  for (const it of ['2 pints milk','Cat litter','Bin bags']) { await A.getByLabel('New shopping item').fill(it); await A.getByRole('button',{name:'Add',exact:true}).click(); await A.waitForTimeout(300); }
  console.log('shop added:', shop.map(x=>x.name+'/'+x.added_by).join(', '));
  await A.getByLabel('Got Cat litter').click(); await A.waitForTimeout(300);
  await A.getByLabel('Remove Bin bags').click(); await A.waitForTimeout(300);
  console.log('shop after got/remove:', JSON.stringify(shop.map(x=>[x.name,x.got_by])));
  await A.getByText('Clear bought').click(); await A.waitForTimeout(300);
  console.log('cleared kept for history:', shop.filter(x=>x.cleared_at).map(x=>x.name), 'Got section gone:', await A.getByText('Clear bought').count()===0);
  await A.getByRole('button',{name:"Who's bought what"}).click(); await A.waitForTimeout(200);
  console.log('history shows:', await A.locator('section li').allTextContents());
  await A.screenshot({path:'/tmp/shop.png', fullPage:true});
  console.log('errors', errs); await b.close();
})();
