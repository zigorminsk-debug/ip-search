const { test, expect } = require('@playwright/test');
const fixture = {ip:'1.1.1.1',type:'IPv4',country:'Australia',countryCode:'AU',continent:'Oceania',region:'Queensland',city:'South Brisbane',postal:'4101',latitude:-27.4748,longitude:153.017,isp:'Cloudflare, Inc.',organization:'APNIC',asn:13335,domain:'cloudflare.com',timezone:'Australia/Brisbane',utc:'+10:00',source:'ipwho.is',fetchedAt:'2026-12-06T12:00:00Z'};
async function mockLookup(page) { await page.route('**/api/lookup?*',route=>route.fulfill({json:{data:fixture}})); }
test('demo is explicit, navigation works and page has no script errors',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
  await expect(page.locator('#demo-notice')).toBeVisible();await expect(page.locator('#result-ip')).toHaveText('8.8.8.8');await expect(page.locator('.detail-card')).toHaveCount(6);
  await page.locator('#favorite-button').click();await expect(page.locator('#toast')).toContainText('Сначала выполните поиск');
  await page.locator('[data-view="history"]').click();await expect(page.locator('#history-list')).toContainText('Здесь начнётся ваша история');
  await page.locator('[data-view="settings"]').click();await expect(page.locator('#save-history')).toBeChecked();expect(errors).toEqual([]);
});
test('search, favorite, history, persistence and JSON export',async({page})=>{
  await mockLookup(page);await page.goto('/');await page.locator('#ip-input').fill('1.1.1.1');await page.locator('#search-button').click();
  await expect(page.locator('#result-ip')).toHaveText('1.1.1.1');await expect(page.locator('#demo-notice')).toBeHidden();await expect(page.locator('#result-isp')).toHaveText('Cloudflare, Inc.');await expect(page.locator('#history-count')).toHaveText('1');
  await page.locator('#favorite-button').click();await expect(page.locator('#favorite-count')).toHaveText('1');await expect(page.locator('#favorite-button')).toHaveAttribute('aria-pressed','true');
  const downloadPromise=page.waitForEvent('download');await page.locator('#export-button').click();const download=await downloadPromise;expect(download.suggestedFilename()).toBe('black-hat-analysis-1.1.1.1.json');
  const stream=await download.createReadStream();let body='';for await(const chunk of stream)body+=chunk;expect(JSON.parse(body).ip).toBe('1.1.1.1');
  await page.reload();await page.locator('[data-view="favorites"]').click();await expect(page.locator('#favorites-list .saved-row')).toHaveCount(1);await page.getByRole('button',{name:'Открыть',exact:true}).click();await expect(page.locator('#result-ip')).toHaveText('1.1.1.1');await expect(page.locator('#result-state')).toHaveText('Готово');
  await page.locator('[data-view="history"]').click();await page.locator('#clear-history').click();await page.locator('#confirm-ok').click();await expect(page.locator('#history-count')).toHaveText('0');
});
test('real backend rejects local and malformed IP without outbound request',async({page})=>{
  await page.goto('/');await page.locator('#ip-input').fill('192.168.1.1');await page.locator('#search-button').click();await expect(page.locator('#search-error')).toContainText('локальный');
  await page.locator('#ip-input').fill('not-an-ip');await page.locator('#search-button').click();await expect(page.locator('#search-error')).toContainText('корректный');await expect(page.locator('#search-button')).toBeEnabled();
});
test('network error does not overwrite existing result',async({page})=>{
  await page.route('**/api/lookup?*',route=>route.fulfill({status:502,json:{error:'Проверьте интернет-соединение'}}));await page.goto('/');await page.locator('#ip-input').fill('8.8.8.8');await page.locator('#search-button').click();await expect(page.locator('#search-error')).toContainText('интернет');await expect(page.locator('#demo-notice')).toBeVisible();await expect(page.locator('#search-button')).toBeEnabled();
});
test('history can be disabled and all saved data can be deleted',async({page})=>{
  await mockLookup(page);await page.goto('/#settings');await page.locator('#save-history').uncheck();await page.locator('[data-view="search"]').click();await page.locator('#ip-input').fill('1.1.1.1');await page.locator('#search-button').click();await expect(page.locator('#result-ip')).toHaveText('1.1.1.1');await expect(page.locator('#history-count')).toHaveText('0');await page.locator('#favorite-button').click();await expect(page.locator('#favorite-count')).toHaveText('1');await page.locator('[data-view="settings"]').click();await page.locator('#delete-data').click();await page.locator('#confirm-ok').click();await expect(page.locator('#favorite-count')).toHaveText('0');await page.reload();await expect(page.locator('#save-history')).not.toBeChecked();
});
test('mobile layout has no horizontal overflow and remains usable',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.locator('#search-button')).toBeVisible();await page.locator('[data-view="favorites"]').click();await expect(page.locator('#favorites-list')).toBeVisible();
});
test('provider values are rendered as text, not HTML',async({page})=>{
  await page.route('**/api/lookup?*',route=>route.fulfill({json:{data:{...fixture,isp:'<img src=x onerror=alert(1)>'}}}));await page.goto('/');await page.locator('#ip-input').fill('1.1.1.1');await page.locator('#search-button').click();await expect(page.locator('#result-isp')).toHaveText('<img src=x onerror=alert(1)>');await expect(page.locator('#result-isp img')).toHaveCount(0);
});
test('IPv6 and missing fields display without inventing a location',async({page})=>{
  await page.route('**/api/lookup?*',route=>route.fulfill({json:{data:{...fixture,ip:'2001:4860:4860::8888',type:'IPv6',latitude:null,longitude:null,postal:'',timezone:''}}}));await page.goto('/');await page.locator('#ip-input').fill('2001:4860:4860::8888');await page.locator('#search-button').click();await expect(page.locator('#ip-type')).toHaveText('IPv6');await expect(page.locator('#result-ip')).toHaveClass('long-ip');await expect(page.locator('#map-marker')).toBeHidden();await expect(page.locator('#map-coordinates')).toHaveText('—');
});
test('own-IP preview button uses the empty-IP server endpoint',async({page})=>{
  let ip=null;await page.route('**/api/lookup?*',route=>{ip=new URL(route.request().url()).searchParams.get('ip');return route.fulfill({json:{data:fixture}});});await page.goto('/');await expect(page.locator('#own-ip')).toHaveText('IP сервера');await page.locator('#own-ip').click();await expect(page.locator('#result-ip')).toHaveText('1.1.1.1');expect(ip).toBe('');
});
test('renamed product has an About screen, F1 and ten working icon previews',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(page).toHaveTitle(/Black Hat analysis/);
 await page.locator('[data-view="about"]').click();await expect(page.locator('#view-about')).toBeVisible();await expect(page.locator('#breadcrumb-title')).toHaveText('О программе');await expect(page.locator('.icon-option')).toHaveCount(10);
 for(const image of await page.locator('.icon-option img').all())expect(await image.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
 await page.locator('.icon-preview-button').nth(7).click();await expect(page.locator('#icon-preview')).toBeVisible();await expect(page.locator('#icon-preview-title')).toHaveText('08 · Монограмма BH');await page.keyboard.press('Escape');await expect(page.locator('#icon-preview')).toBeHidden();
 await page.locator('[data-view="search"]').click();await page.keyboard.press('F1');await expect(page.locator('#view-about')).toBeVisible();expect(errors).toEqual([]);
});
test('larger fonts and About gallery fit desktop, minimum window and mobile widths',async({page})=>{
 for(const width of [1440,1024,920,390]){
  await page.setViewportSize({width,height:980});await page.goto('/#about');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('[data-view="search"]').click();expect(await page.locator('#ip-input').evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});
test('legacy localStorage history survives the branding change',async({page})=>{
 await page.goto('/');await page.evaluate(record=>localStorage.setItem('ipatlas.history',JSON.stringify([record])),fixture);await page.reload();await page.locator('[data-view="history"]').click();await expect(page.locator('#history-list')).toContainText('1.1.1.1');
});
test('MikroTik export command is exact in About and beside import, including mobile',async({page})=>{
 const command='/ip firewall address-list print terse file=bruteforce.txt where list="bruteforce_blacklist"';
 await page.goto('/#about');await expect(page.locator('#mikrotik-export-command')).toHaveText(command);await expect(page.locator('.mikrotik-guide')).toContainText('Files');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('[data-view="traffic"]').click();await page.locator('.mikrotik-inline summary').click();await expect(page.locator('.mikrotik-inline code').first()).toHaveText(command);await expect(page.locator('.mikrotik-inline pre')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('user-selected gold shield appears in branding and About gallery',async({page})=>{
 await page.goto('/#about');await expect(page.locator('.icon-option.selected')).toHaveCount(1);await expect(page.locator('.icon-option.selected')).toContainText('02 · Золотой щит ✓');await expect(page.locator('.icon-chooser-heading')).toContainText('ВЫБРАНА № 02');await expect(page.locator('.brand img')).toHaveAttribute('src','icon.svg');
 expect(await page.locator('.brand img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
 await page.locator('.icon-option.selected button').click();await expect(page.locator('#icon-preview-title')).toHaveText('02 · Золотой щит');await expect(page.locator('#icon-preview')).toContainText('Текущая иконка приложения — № 02');
});
