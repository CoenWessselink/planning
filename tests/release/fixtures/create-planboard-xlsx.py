"""Independent interchange fixture: run manually with openpyxl 3.1+.
The committed XLSX is read in Chromium; application code never generates it.
"""
from datetime import datetime
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.comments import Comment
from openpyxl.formatting.rule import CellIsRule, FormulaRule
book = Workbook()
sheet = book.active
sheet.title = 'Montage'
sheet.append(['Aantal', 'Uren', 'Totaal', 'Status', 'Deadline', 'Tekening', 'Notities'])
sheet.append([4, 2.5, '=A2*B2', 'Open', datetime(2026, 12, 10), 'Werktekening', '_x0041_ ≤ 30'])
sheet.append([6, 3, '=A3*B3', 'Gereed', datetime(2026, 12, 19), '=HYPERLINK("https://example.test")', 'Veilig als tekst'])
sheet['F3'].data_type = 's'
sheet['F4'] = 'Montagepakket'
sheet.merge_cells('F4:G4')
sheet['A2'].font = Font(name='Calibri', size=18, bold=True, color='FF19344D')
sheet['A2'].fill = PatternFill('solid', fgColor='FFDDEEFF')
sheet['A2'].alignment = Alignment(horizontal='right', vertical='bottom')
sheet['D2'].comment = Comment('Controle voor vertrek', 'Planner')
sheet['F2'].hyperlink = 'https://drawings.example.test/42?rev=2&paper=A3'
sheet.row_dimensions[2].height = 31.5
sheet.column_dimensions['A'].width = 25
sheet.freeze_panes = 'B2'
sheet.conditional_formatting.add('D2:D4', CellIsRule(operator='equal', formula=['"Open"'], fill=PatternFill('solid', fgColor='FFFFCCCC'), font=Font(bold=True), stopIfTrue=True))
sheet.conditional_formatting.add('E2:E4', FormulaRule(formula=['AND(ISNUMBER(E2),E2<DATE(2026,12,15))'], fill=PatternFill('solid', fgColor='FFFFFF99'), stopIfTrue=True))
sheet.conditional_formatting.add('C2:C4', CellIsRule(operator='greaterThan', formula=['15'], fill=PatternFill('solid', fgColor='FFCCFFCC'), stopIfTrue=True))
second = book.create_sheet('Werkplaats')
second.append(['Keuze', 'Omschrijving'])
second.append(['WP1', 'Lassen'])
book.save(Path(__file__).with_name('planboard-independent.xlsx'))
