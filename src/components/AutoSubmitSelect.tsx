"use client";
import type { SelectHTMLAttributes } from "react";

/** select ที่เลือกแล้วบันทึกทันที (ส่งฟอร์มที่ครอบอยู่) ไม่ต้องกดปุ่ม */
export function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
