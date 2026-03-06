"""
Excel → CSV 변환 스크립트
대상 파일: 클로드 ■ 26년 2월 S&OP 자료 PSI_최종.xlsx
각 시트를 별도의 CSV 파일로 저장합니다.
"""

import pandas as pd
import os

# ─── 설정 ──────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
EXCEL_FILE = os.path.join(BASE_DIR, "클로드 ■ 26년 2월 S&OP 자료 PSI_최종.xlsx")
OUTPUT_DIR = os.path.join(BASE_DIR, "PSI_csv")
# ────────────────────────────────────────────────────────

def excel_to_csv(excel_path: str, output_dir: str) -> None:
    os.makedirs(output_dir, exist_ok=True)

    print(f"[읽기] {excel_path}")
    xl = pd.ExcelFile(excel_path)
    sheets = xl.sheet_names
    print(f"  → 시트 {len(sheets)}개 발견: {sheets}\n")

    for sheet in sheets:
        df = pd.read_excel(excel_path, sheet_name=sheet, header=0)

        # 시트 이름에서 파일명으로 사용할 수 없는 문자 제거
        safe_name = "".join(c if c not in r'\/:*?"<>|' else "_" for c in sheet)
        csv_path = os.path.join(output_dir, f"{safe_name}.csv")

        df.to_csv(csv_path, index=False, encoding="utf-8-sig")
        print(f"  [OK] [{sheet}]  ->  {os.path.basename(csv_path)}"
              f"  ({len(df):,}rows x {len(df.columns)}cols)")

    print(f"\n완료! CSV 파일 저장 위치: {output_dir}")


if __name__ == "__main__":
    excel_to_csv(EXCEL_FILE, OUTPUT_DIR)
