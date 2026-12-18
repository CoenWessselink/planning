"""Rebuild the independent native Excel indentation fixture with openpyxl."""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment

book = Workbook()
sheet = book.active
sheet.title = "Hiërarchie"
sheet.append(["Projectnummer", "Projectnaam", "Taak-ID", "Taak", "Uren"])
sheet.append(["I100", "Hoofd uit Excel", "", "", ""])
sheet.append(["I100-A", "Deel uit Excel", "", "", ""])
sheet.append(["", "", "", "Voorbereiding", ""])
sheet.append(["", "", "I1", "Montagewerk", 8])
for cell, level in [("B3", 1), ("D4", 2), ("D5", 3)]:
    sheet[cell].alignment = Alignment(indent=level)
book.save(Path(__file__).with_name("smart-import-native-hierarchy.xlsx"))
