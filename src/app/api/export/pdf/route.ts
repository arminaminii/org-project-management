import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const type = searchParams.get('type') || 'programs'

  // PDF generation stub - will be implemented with a proper PDF library
  return NextResponse.json({
    message: 'تولید فایل PDF به‌زودی پیاده‌سازی خواهد شد',
    type,
    note: 'لطفاً از فرمت‌های Excel یا CSV استفاده کنید. تولید PDF نیاز به کتابخانه اختصاصی PDF مانند jsPDF یا Puppeteer دارد.',
    supportedFormats: ['xlsx', 'csv'],
  })
}
