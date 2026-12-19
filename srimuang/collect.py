"""Archive the market's Thai wholesale vegetable report, one CSV per Bangkok date."""
import csv, html, re, time
from datetime import datetime, timedelta, timezone, date
from pathlib import Path
from urllib.request import urlopen

URL = 'https://www.taladsrimuang.com/site/product/report_all.php?id=1'
ROOT = Path(__file__).resolve().parent
MONTHS = 'มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม'.split()
TODAY = datetime.now(timezone(timedelta(hours=7))).date()

def thai(cell):
    span = re.search(r'<span class="blank_th">(.*?)</span>', cell, re.S)
    return ' '.join(re.sub('<[^>]+>', '', span[1] if span else cell).split())

def parse(page, day):
    page = html.unescape(page)
    stamp = re.search(r'ประจำวันที่\s+(\d+)\s+([ก-๙]+)\s+(\d{4})', page)
    if not stamp or date(int(stamp[3])-543, MONTHS.index(stamp[2])+1, int(stamp[1])) != day:
        raise ValueError('Report date mismatch: '+str(day))
    tables = page.split('<table class="product_re_table">')[1:]
    rows = []
    if len(tables)<3:
        raise ValueError('Missing tables')
    for table in tables:
        table = table.split('</table>')[0]
        category = thai(table.split('</th>')[0]).split(maxsplit=1)[-1]
        cells = re.findall(r'<td[^>]*>(.*?)</td>', table, re.S)
        group = ''
        before = len(rows)
        for i in range(0,len(cells),3):
            name, price, unit = map(thai,cells[i:i+3])
            if not price and not unit and 'blank_th' not in cells[i]:
                group = name
                continue
            raw = re.sub(r'[,\s]', '', price)
            low = high = ''
            if raw not in ('','-'):
                match = re.fullmatch(r'(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?',raw)
                if not match or not name or not unit:
                    raise ValueError((name,price,unit))
                low, high = match[1], match[2] or match[1]
                if float(low)>float(high):
                    low = high = ''  # Keep reversed ranges only in the original quote
            rows.append([day,category,group,name,low,high,unit,price])
        if len(rows)==before:
            raise ValueError(category)
    if len(rows)<80 or not any(r[4] for r in rows):
        raise ValueError('Incomplete report')
    return rows

def collect(day):
    path = ROOT / f'{day}.csv'
    if path.exists():
        return
    url = URL if day==TODAY else URL+'&check_price_date='+str(day)
    with urlopen(url,timeout=35) as response:
        rows = parse(response.read().decode('utf-8'),day)
    temp = path.with_suffix('.tmp')
    with temp.open('w',encoding='utf-8-sig',newline='') as out:
        writer = csv.writer(out)
        writer.writerow(['วันที่','หมวด','กลุ่ม','สินค้า','ต่ำสุด (บาท)','สูงสุด (บาท)','หน่วย','ราคาตามประกาศ'])
        writer.writerows(rows)
    temp.replace(path)
    print(day,len(rows),path)

if __name__=='__main__':
    day = TODAY
    failed = []
    while day >= date(2026,12,19):
        if not (ROOT/f'{day}.csv').exists():
            try:
                collect(day)
            except Exception as err:
                failed.append((str(day),str(err)))
            time.sleep(1)
        day -= timedelta(days=1)
    if failed:
        raise SystemExit(str(failed))
