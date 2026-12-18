"""Independent reader fixture, generated with openpyxl 3.1+; no app writer used."""
from datetime import datetime
from pathlib import Path
from openpyxl import Workbook
book = Workbook()
book.epoch = datetime(1904, 1, 1)
sheet = book.active
sheet.title = 'Native formaten'
sheet.append(['Projectnummer', 'Projectnaam', 'Start', 'Einde', 'Uren'])
sheet.append([14, 'Getallen en datums', datetime(2026, 12, 14), datetime(2026, 12, 15), 8.5])
for cell, number_format in [('A2', '000000'), ('C2', 'dd/mm/yyyy'), ('D2', 'yyyy-mm-dd'), ('E2', '0.00')]:
    sheet[cell].number_format = number_format
book.save(Path(__file__).with_name('smart-import-native-formats.xlsx'))
