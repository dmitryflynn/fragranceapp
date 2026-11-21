import {test,expect,type Page} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/');});
 test('multiple bottle formats survive reload and offline navigation',async({page,context})=>{
 await expect(page.getByRole('button',{name:'Add fragrance',exact:true})).toBeVisible();
 await expect(page.getByText('New here? Open a fragrance below, then tap Add to collection.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await expect(page.getByText(/Not affiliated with these retailers|We earn a commission if you buy through these links/)).toBeVisible();
 await page.getByRole('button',{name:'Add to collection',exact:true}).click();
 await page.getByRole('textbox',{name:'Size (mL)',exact:true}).fill('100');
 await page.getByRole('button',{name:'Add bottle',exact:true}).click();
 await expect(page.getByText('1 active item in your collection',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Add to collection',exact:true}).click();
 await page.getByRole('button',{name:'sample',exact:true}).click();
 await page.getByRole('textbox',{name:'Size (mL)',exact:true}).fill('2');
 await page.getByRole('button',{name:'Add bottle',exact:true}).click();
 await expect(page.getByText('2 active items in your collection',{exact:true})).toBeVisible();
 await page.reload();await expect(page.getByText('2 active items in your collection',{exact:true})).toBeVisible();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);
 await page.getByRole('link',{name:'Collection',exact:true}).click();
 await expect(page.getByText('100 mL · bottle',{exact:true})).toBeVisible();
 await expect(page.getByText('2 mL · sample',{exact:true})).toBeVisible();
 await context.setOffline(false);
 await page.getByRole('link',{name:'Discover',exact:true}).click();
 await expect(page.getByText('New here? Open a fragrance below, then tap Add to collection.',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Add fragrance',exact:true})).toBeVisible();
});
test('private missing fragrance can be recorded and found',async({page})=>{
 await page.getByRole('button',{name:'Add fragrance',exact:true}).click();
 await page.getByRole('textbox',{name:'Fragrance name',exact:true}).fill('Rain on the terrace');
 await page.getByRole('textbox',{name:'House / brand',exact:true}).fill('Private Atelier');
 await page.getByRole('textbox',{name:'Key notes (comma separated)',exact:true}).fill('Vetiver, Cedar');
 await page.getByRole('button',{name:'Save private fragrance',exact:true}).click();
 await page.getByRole('textbox',{name:'Search fragrances, houses or notes',exact:true}).fill('Rain on the terrace');
 await expect(page.getByRole('link',{name:'View Rain on the terrace, Eau de parfum',exact:true})).toBeVisible();
 await page.reload();await page.getByRole('textbox',{name:'Search fragrances, houses or notes',exact:true}).fill('Rain on the terrace');
 await page.getByRole('link',{name:'View Rain on the terrace, Eau de parfum',exact:true}).click();
 await expect(page.getByText('Your private entry.',{exact:false})).toBeVisible();
});
test('sampling workflow stores private impressions and decision',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Plan to sample',exact:true}).click();
 await page.getByRole('link',{name:'Collection',exact:true}).click();
 await page.getByRole('button',{name:'Sampling',exact:true}).click();
 await page.getByRole('button',{name:'Record a sample test',exact:true}).click();
 await page.getByRole('textbox',{name:'Opening, drydown and your overall impression',exact:true}).fill('Almond first, then a softer leather.');
 await page.getByRole('button',{name:'Not for me',exact:true}).click();
 await page.getByRole('button',{name:'Save sample test',exact:true}).click();
 await page.getByRole('button',{name:'Tested',exact:true}).click();
 await expect(page.getByText('Almond first, then a softer leather.',{exact:true})).toBeVisible();
 await expect(page.getByText('3/5 · Decision: pass',{exact:true})).toBeVisible();
});
test('virtual cap and spray do not create wears or change inventory',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Explore in 3D',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Remove cap',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeEnabled();
 const before=await page.evaluate(()=>localStorage.getItem('scent-library.v1'));
 await page.getByRole('button',{name:'Spray',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spraying…',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeEnabled();
 expect(await page.evaluate(()=>localStorage.getItem('scent-library.v1'))).toBe(before);
 await page.getByRole('button',{name:'Replace cap',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeDisabled();
});
test('a wear can be edited and is visible in journal after a reload',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Record a wear',exact:true}).click();
 await page.getByRole('textbox',{name:'Your impressions',exact:true}).fill('A quiet evening test.');
 await expect(page.getByRole('textbox',{name:'Longevity in hours (optional observation)',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Add optional observations',exact:true}).click();
 await page.getByRole('textbox',{name:'Longevity in hours (optional observation)',exact:true}).fill('5');
 await page.getByRole('button',{name:'Record wear',exact:true}).click();
 await page.getByRole('link',{name:'Journal',exact:true}).click();
 await expect(page.getByText('A quiet evening test.',{exact:true}).filter({visible:true})).toBeVisible();
 await page.getByRole('button',{name:'Edit diary entry',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Your impressions',exact:true})).toHaveValue('A quiet evening test.');
 await expect(page.getByRole('textbox',{name:'Longevity in hours (optional observation)',exact:true})).toHaveValue('5');
 await page.getByRole('textbox',{name:'Your impressions',exact:true}).fill('An edited evening test.');
 await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await expect(page.getByText('An edited evening test.',{exact:true}).filter({visible:true})).toHaveCount(1);
 await page.reload();await expect(page.getByText('An edited evening test.',{exact:true}).filter({visible:true})).toBeVisible();await expect(page.getByText('Your observed longevity: 5 hours',{exact:true}).filter({visible:true})).toBeVisible();
});
test('cap control opens the interactive view directly from the bottle illustration',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Remove cap',exact:true}).click();
 // The first cap press lazily loads the WebGL viewer, which is slow under software rendering.
 await expect(page.getByRole('button',{name:'Replace cap',exact:true})).toBeVisible({timeout:20000});
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Show bottle illustration',exact:true}).click();
 await expect(page.getByRole('button',{name:'Remove cap',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeDisabled();
});

test('rotation starts honestly and wishlist shortcut selects the correct tab',async({page})=>{
 await expect(page.getByRole('button',{name:'Start your wear journal',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'Open wishlist',exact:true}).click();
 await expect(page.getByRole('button',{name:'Wishlist',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'New shelf',exact:false})).toHaveCount(0);
});

test('sample rotation shows the open sample once and survives reload',async({page})=>{
 const opened=new Date();opened.setDate(opened.getDate()-30);const openedDate=opened.toLocaleDateString('en-CA');
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Add to collection',exact:true}).click();
 await page.getByRole('button',{name:'sample',exact:true}).click();
 await page.getByRole('textbox',{name:'Size (mL)',exact:true}).fill('2');
 await page.getByRole('textbox',{name:'Opened on (YYYY-MM-DD, optional)',exact:true}).fill(openedDate);
 await page.getByRole('button',{name:'Add bottle',exact:true}).click();
 await page.getByRole('link',{name:'Collection',exact:true}).click();
 await expect(page.getByText('1 item in your vault',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Open rotation',exact:true}).click();
 await expect(page.getByText('Sample rotation',{exact:true}).filter({visible:true})).toBeVisible();
 await expect(page.getByText('Wear next · oldest open',{exact:true}).filter({visible:true})).toBeVisible();
 await expect(page.getByText(/Opened 30 days ago/).filter({visible:true}).first()).toBeVisible();
 await expect(page.getByText('Sample · 2 mL',{exact:true}).filter({visible:true}).first()).toBeVisible();
 const bottleCount=()=>page.evaluate(()=>{
  const raw=localStorage.getItem('scent-library.v1');if(!raw)return 0;
  return Object.values((JSON.parse(raw) as {records:Record<string,{kind?:string;deleted?:boolean}>}).records).filter(r=>r.kind==='bottle'&&!r.deleted).length;
 });
 expect(await bottleCount()).toBe(1);
 await page.reload();
 await expect(page.getByText('Sample rotation',{exact:true}).filter({visible:true})).toBeVisible();
 await expect(page.getByText(/Opened 30 days ago/).filter({visible:true}).first()).toBeVisible();
 expect(await bottleCount()).toBe(1);
 await page.getByRole('link',{name:'Discover',exact:true}).click();
 await expect(page.getByText('Sample to wear next',{exact:true})).toBeVisible();
 await expect(page.getByText('Your recent wear',{exact:true})).toBeVisible();
 await page.getByRole('link',{name:'Open samples',exact:true}).click();
 await expect(page.getByText('Sample rotation',{exact:true}).filter({visible:true})).toBeVisible();
});

async function addSample(page:Page,name:string,opened:string){
 await page.getByRole('link',{name:`View ${name}, Eau de parfum`,exact:true}).filter({visible:true}).first().click();
 await page.getByRole('button',{name:'Add to collection',exact:true}).click();
 await page.getByRole('button',{name:'sample',exact:true}).click();
 await page.getByRole('textbox',{name:'Size (mL)',exact:true}).fill('2');
 await page.getByRole('textbox',{name:'Opened on (YYYY-MM-DD, optional)',exact:true}).fill(opened);
 await page.getByRole('button',{name:'Add bottle',exact:true}).click();
 await page.getByRole('link',{name:'Discover',exact:true}).click();
}

test('a free account sees the rotation gate and a mock Plus purchase persists',async({page})=>{
 const daysAgo=(days:number)=>{const d=new Date();d.setDate(d.getDate()-days);return d.toLocaleDateString('en-CA');};
 await addSample(page,'Fucking Fabulous',daysAgo(30));
 await addSample(page,'Oud Wood',daysAgo(20));
 await addSample(page,'Lost Cherry',daysAgo(10));
 await page.getByRole('link',{name:'Collection',exact:true}).click();
 await page.getByRole('button',{name:'Open rotation',exact:true}).click();
 await expect(page.getByText(/1 more sample is hidden/)).toBeVisible();
 await expect(page.getByText('Unlock full rotation',{exact:true})).toBeVisible();
 await expect(page.getByText('Lost Cherry',{exact:true}).filter({visible:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Unlock full rotation',exact:true}).click();
 await expect(page.getByText('No live price configured',{exact:true})).toBeVisible();
 await expect(page.getByText('Local preview only. This is not a store product.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Activate preview Plus',exact:true}).click();
 await expect(page.getByText('Plus is active',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.getByText(/more samples are hidden/)).toHaveCount(0);
 await expect(page.getByText('Lost Cherry',{exact:true}).filter({visible:true}).first()).toBeVisible();
 await page.reload();
 await expect(page.getByText('Lost Cherry',{exact:true}).filter({visible:true}).first()).toBeVisible();
 await expect(page.getByText('Unlock full rotation',{exact:true})).toHaveCount(0);
 await page.goto('/premium');
 await expect(page.getByText('Plus is active',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Activate preview Plus',exact:true})).toHaveCount(0);
});

test('the account deletion web resource opens the account screen',async({page})=>{
 await page.goto('/delete-account');
 await expect(page.getByRole('heading',{name:'Profile',exact:true})).toBeVisible();
 await expect(page.getByText('A collection that belongs to you.',{exact:true})).toBeVisible();
 await expect(page).toHaveURL(/\/profile\?delete=1/);
});
