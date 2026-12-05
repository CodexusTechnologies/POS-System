"""
Capture the README screenshots of Codexus POS.

Usage:
  npm run seed && npm run build && npm start     (in one terminal)
  python3 scripts/screenshots.py                  (in another)

Requires: pip install playwright && playwright install chromium
"""
import json
import os
import sys
import urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('POS_URL', 'http://localhost:4000')
OUT = os.path.join(os.path.dirname(__file__), '..', 'docs', 'screenshots')
os.makedirs(OUT, exist_ok=True)


def api(path, body=None, token=None):
    req = urllib.request.Request(BASE + '/api' + path, method='POST' if body is not None else 'GET')
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b'{}')


def main():
    token = api('/auth/login', {'username': 'admin', 'password': 'admin123'})['token']
    api('/shifts/open', {'opening_float_cents': 20000}, token)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get('PW_CHANNEL') or None)
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5)
        page = ctx.new_page()

        def shot(name, full=False, wait=600):
            page.wait_for_timeout(wait)
            page.screenshot(path=os.path.join(OUT, name + '.png'), full_page=full)
            print('saved', name)

        # Login
        page.goto(BASE + '/login')
        page.evaluate("localStorage.clear(); localStorage.setItem('codexus_theme','light')")
        page.reload()
        page.wait_for_selector('.login-card')
        shot('01-login')
        page.click('text=Quick PIN')
        for d in '1111'[:3]:
            page.click(f'.pin-pad button:text-is("{d}")')
        shot('02-login-pin', wait=300)

        # Signed in
        page.evaluate(f"localStorage.setItem('codexus_pos_token', '{token}')")
        page.goto(BASE + '/dashboard')
        page.wait_for_selector('.stat')
        shot('03-dashboard', wait=1200)
        page.screenshot(path=os.path.join(OUT, '03b-dashboard-full.png'), full_page=True)

        # Register with a realistic cart
        page.goto(BASE + '/pos')
        page.wait_for_selector('.tile')
        for name, times in [('Caffe Latte', 2), ('Butter Croissant', 2), ('Mango Smoothie', 1), ('Chicken Sandwich', 1), ('Dark Chocolate Bar', 1)]:
            for _ in range(times):
                page.click(f'.tile:has-text("{name}")')
        page.click('.cart-add-customer')
        page.fill('.modal .search input', 'Emily')
        page.wait_for_timeout(500)
        page.click('.pick-row:has-text("Emily Carter")')
        page.evaluate("document.querySelector('.product-grid').scrollTop = 0")
        shot('04-register', wait=500)

        page.click('.cat-chip:has-text("Hot Drinks")')
        shot('04b-register-category', wait=300)
        page.click('.cat-chip:has-text("All items")')

        page.click('.pay-btn')
        page.wait_for_selector('.pay-modal')
        page.click('.quick-cash button >> nth=2')
        page.click('.method-cash')
        shot('05-payment', wait=400)
        page.click('.complete-btn')
        page.wait_for_selector('.sale-done')
        shot('06-sale-complete', wait=600)
        page.click('text=New sale')

        # Split payment demo
        for name in ['Wireless Earbuds', 'USB C Cable 1m']:
            page.click(f'.tile:has-text("{name}")')
        page.click('.pay-btn')
        page.wait_for_selector('.pay-modal')
        page.click('.keypad button:text-is("2")')
        page.click('.keypad button:text-is("0")')
        page.click('.method-cash')
        page.click('.method-card')
        shot('05b-split-payment', wait=400)
        page.keyboard.press('Escape')
        page.click('.chip-btn.danger')

        # Sales
        page.goto(BASE + '/sales')
        page.wait_for_selector('.table tbody tr')
        shot('07-sales')
        page.click('.table tbody tr >> nth=0')
        page.wait_for_selector('.drawer .receipt')
        shot('08-sale-detail', wait=500)

        # Products
        page.goto(BASE + '/products')
        page.wait_for_selector('.table tbody tr')
        shot('09-products')
        page.click('.table tbody tr:has-text("Cappuccino")')
        shot('10-product-edit', wait=400)

        # Inventory
        page.goto(BASE + '/inventory')
        page.wait_for_selector('.table tbody tr')
        page.click('.segmented button:text-is("Low")')
        shot('11-inventory')
        page.click('.tab:has-text("Movement history")')
        page.wait_for_selector('.table tbody tr')
        shot('12-stock-movements')

        # Customers
        page.goto(BASE + '/customers')
        page.wait_for_selector('.table tbody tr')
        shot('13-customers')
        page.click('.table tbody tr >> nth=0')
        page.wait_for_selector('.profile')
        shot('14-customer-profile', wait=500)

        # Purchasing
        page.goto(BASE + '/purchasing')
        page.wait_for_selector('.table tbody tr')
        shot('15-purchasing')
        page.click('text=New purchase order')
        page.wait_for_selector('.suggest')
        page.click('.suggest')
        shot('16-purchase-order', wait=400)
        page.keyboard.press('Escape')

        # Reports
        page.goto(BASE + '/reports')
        page.wait_for_selector('.heatmap')
        shot('17-reports', wait=1000)
        page.screenshot(path=os.path.join(OUT, '17b-reports-full.png'), full_page=True)

        # Shifts
        page.goto(BASE + '/shifts')
        page.wait_for_selector('.table tbody tr')
        shot('18-shifts')

        # Team
        page.goto(BASE + '/users')
        page.wait_for_selector('.table tbody tr')
        shot('19-team')

        # Settings
        page.goto(BASE + '/settings')
        page.wait_for_selector('.settings')
        page.click('.tab:has-text("Receipt")')
        shot('20-settings-receipt')

        # Dark mode
        page.evaluate("localStorage.setItem('codexus_theme','dark')")
        page.goto(BASE + '/dashboard')
        page.wait_for_selector('.stat')
        shot('21-dark-dashboard', wait=1200)
        page.goto(BASE + '/pos')
        page.wait_for_selector('.tile')
        for name in ['Cappuccino', 'Cinnamon Roll', 'Fresh Orange Juice']:
            page.click(f'.tile:has-text("{name}")')
        shot('22-dark-register')
        page.click('.chip-btn.danger')

        # Mobile view
        m = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True)
        mp = m.new_page()
        mp.goto(BASE + '/login')
        mp.evaluate(f"localStorage.setItem('codexus_pos_token', '{token}'); localStorage.setItem('codexus_theme','light')")
        mp.goto(BASE + '/dashboard')
        mp.wait_for_selector('.stat')
        mp.wait_for_timeout(1000)
        mp.screenshot(path=os.path.join(OUT, '23-mobile-dashboard.png'))
        print('saved 23-mobile-dashboard')

        browser.close()


if __name__ == '__main__':
    sys.exit(main())
