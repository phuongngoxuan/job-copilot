# UI Spec — Job Copilot

> Mục tiêu: giao diện **gọn, nhanh, dễ đọc, trông chuyên nghiệp như một sản phẩm SaaS thật** (cảm giác giống Linear / Vercel dashboard), không phải trang demo.
> Người dùng mở app mỗi sáng 10–15 phút: phải thấy ngay "hôm nay có gì đáng apply" trong 3 giây.

---

## 1. Nguyên tắc thiết kế
1. **Quyết định trước, chi tiết sau.** Mỗi màn hình trả lời 1 câu hỏi chính (vd. Inbox: "job nào đáng xem?"). Chi tiết mở bằng click.
2. **Số liệu là nhân vật chính.** Điểm phù hợp, lương, số ngày — chữ lớn, căn phải, `tabular-nums`.
3. **Màu có ý nghĩa.** Chỉ dùng màu để mã hoá trạng thái/điểm. Còn lại trung tính.
4. **Mật độ vừa phải.** Bảng gọn (row 44px), nhiều khoảng trắng giữa các nhóm.
5. **Bàn phím là hạng nhất.** Mọi thao tác thường dùng có phím tắt.
6. **Không bao giờ để màn hình trống vô nghĩa.** Empty state luôn có hướng dẫn + nút hành động.

## 2. Design tokens

### 2.1. Công nghệ
- Tailwind CSS + **shadcn/ui** (Radix) + **lucide-react** (icon) + **Recharts** (biểu đồ) + **sonner** (toast) + **@dnd-kit** (kéo thả Kanban) + **cmdk** (command palette).
- Font: **Be Vietnam Pro** (Google Fonts, hỗ trợ tiếng Việt rất tốt) cho UI; **JetBrains Mono** cho số liệu kỹ thuật/code.
- Theme: light + dark, theo hệ điều hành, có nút chuyển. Lưu lựa chọn trong localStorage.

### 2.2. Màu (CSS variables, định dạng HSL của shadcn)
| Token | Light | Dark | Dùng cho |
|---|---|---|---|
| `--background` | 0 0% 100% | 240 10% 4% | Nền trang |
| `--foreground` | 240 10% 4% | 0 0% 98% | Chữ chính |
| `--card` | 0 0% 100% | 240 6% 7% | Thẻ, panel |
| `--muted` | 240 5% 96% | 240 4% 14% | Nền phụ, hover |
| `--muted-foreground` | 240 4% 46% | 240 5% 65% | Chữ phụ |
| `--border` | 240 6% 90% | 240 4% 16% | Viền |
| `--primary` | 243 75% 59% (indigo) | 243 75% 65% | Nút chính, link, focus |
| `--primary-foreground` | 0 0% 100% | 0 0% 100% | Chữ trên primary |
| `--destructive` | 0 72% 51% | 0 63% 55% | Xoá, red flag |
| `--success` | 142 71% 36% | 142 60% 45% | Green flag, offer |
| `--warning` | 38 92% 45% | 38 92% 55% | Cảnh báo, "chưa có story" |
| `--chart-1` | 212 75% 51% | 211 84% 56% | Series 1 / kỹ năng chưa có (top kỹ năng) |
| `--chart-2` | 20 90% 57% | 20 80% 52% | Series 2 |
| `--chart-3` | 168 100% 36% | 169 100% 33% | Series 3 / kỹ năng "Đã có" (top kỹ năng) |
| `--chart-4` | 41 100% 47% | 40 95% 42% | Series 4 |
| `--chart-5` | 336 77% 72% | 335 72% 59% | Series 5 |

Màu chart (T-026b) chỉ để phân biệt series trong cùng một biểu đồ; luôn kèm nhãn chữ, không bao giờ là cách mã hoá duy nhất.

**Thang điểm phù hợp (score):**
| Điểm | Màu | Nhãn |
|---|---|---|
| 80–100 | success | "Rất hợp" |
| 65–79 | primary | "Hợp" |
| 50–64 | warning | "Cân nhắc" |
| 0–49 | muted-foreground | "Bỏ qua" |

**Trạng thái ứng tuyển:** saved = slate · applied = blue · screening = violet · interview = amber · offer = green · rejected = red (nhạt) · ghosted = gray.

### 2.3. Chữ, khoảng cách, bo góc
- Cỡ chữ: 12 (caption) · 14 (body, mặc định) · 16 (body lớn) · 20 (tiêu đề thẻ) · 24 (tiêu đề trang) · 32 (số KPI).
- Đậm: 400 body · 500 nhãn · 600 tiêu đề.
- Khoảng cách theo bội số 4px. Padding trang 24px (desktop) / 16px (mobile). Gap giữa thẻ 16px.
- Bo góc: 8px (input, button) · 12px (card, dialog).
- Bóng: chỉ dùng cho popover/dialog. Card dùng viền, không dùng bóng.
- Chuyển động: 150ms ease-out cho hover/mở; tôn trọng `prefers-reduced-motion`.

## 3. Quy tắc chung (mọi màn hình)
- **Layout shell:** sidebar trái 240px (thu gọn 64px; trên mobile thành drawer) + topbar 56px (tiêu đề trang, ô tìm kiếm `⌘K`, nút "+ Thêm JD", nút theme, trạng thái chi phí AI hôm nay).
- **Sidebar:** Hôm nay · Inbox · Tracker · Thị trường · Lương · Câu chuyện · Phỏng vấn · Mock interview · Tiến độ của tôi · Cài đặt. Badge số JD mới ở Inbox.
- **3 trạng thái dữ liệu:** loading (Skeleton đúng hình), empty (icon + 1 câu + nút), error (thông báo + "Thử lại").
- **Tác vụ AI chạy lâu (> 1s):** hiển thị tiến trình theo bước ("Đang đọc JD… → Đang phân tích… → Đang chấm điểm…"), không chặn UI; xong thì toast + cập nhật dòng.
- **Toast:** thành công 3s; lỗi giữ đến khi đóng, có nút "Xem chi tiết".
- **Định dạng:** lương `25–35 tr` hoặc `Up to 2.000 USD (~50 tr)`; ngày tương đối ("2 ngày trước") + tooltip ngày đầy đủ; số dùng dấu chấm phân cách nghìn kiểu Việt Nam.
- **Phím tắt toàn cục:** `⌘K`/`Ctrl+K` command palette · `N` thêm JD · `G I` Inbox · `G T` Tracker · `G D` Thị trường · `?` bảng phím tắt.
- **Responsive:** ≥ 1024 đầy đủ; 768–1023 sidebar thu gọn; < 768 bảng → danh sách thẻ, dialog → sheet từ dưới lên.
- **Accessibility:** tương phản ≥ 4.5:1, focus ring `ring-2 ring-primary`, mọi icon-only button có `aria-label`, form có label.
- **Hiệu năng:** Lighthouse Performance ≥ 85, Accessibility ≥ 95; danh sách > 200 dòng dùng phân trang server.

## 4. Đặc tả màn hình

### 4.1. Hôm nay (`/`) — màn hình mặc định
```
┌──────────────────────────────────────────────────────────────────────┐
│ Chào buổi sáng 👋  Thứ Hai, 12/01                                     │
│ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐          │
│ │ 12 JD mới  │ │ 3 rất hợp  │ │ 2 PV sắp   │ │ 5/10 apply │          │
│ │ từ hôm qua │ │ (≥80)      │ │ tới        │ │ tuần này   │          │
│ └────────────┘ └────────────┘ └────────────┘ └────────────┘          │
│ Nên xem hôm nay (top 5 theo điểm)          │ Việc cần làm            │
│ ┌────────────────────────────────────────┐ │ ☐ Gửi CV cho X (hạn T4) │
│ │ 86  Backend Engineer (Python) · ABC …  │ │ ☐ Chuẩn bị PV Y (T5)    │
│ │     25–35 tr · Hybrid · Cầu Giấy       │ │ ☐ Trả lời 3 câu Explain │
│ │     Thiếu: Kafka, Docker   [Xem] [Lưu] │ │   -back                 │
│ └────────────────────────────────────────┘ │ Kỹ năng thiếu hay gặp   │
│ ...                                        │ docker 42% · aws 31%    │
└──────────────────────────────────────────────────────────────────────┘
```
- 4 thẻ KPI click được → mở trang tương ứng đã lọc sẵn.
- "Việc cần làm" lấy từ `applications.next_date` trong 7 ngày + PR chưa trả lời explain-back (nếu bật tích hợp GitHub — tuỳ chọn).

### 4.2. Inbox (`/jobs`)
- Thanh lọc: tìm kiếm text · điểm tối thiểu (slider) · level · hình thức · kỹ năng (multi-select) · nguồn · "chỉ chưa xử lý".
- Bảng: Điểm (badge màu) · Vị trí + Công ty · Lương · Level · Hình thức · Kỹ năng (tối đa 4 tag, +n) · Red flag (icon số lượng) · Ngày · Hành động nhanh (Lưu / Bỏ qua).
- Click dòng → mở **panel chi tiết bên phải** (Sheet 560px) thay vì chuyển trang; `J/K` di chuyển dòng, `S` lưu, `X` bỏ qua, `Enter` mở chi tiết đầy đủ.
- Chọn nhiều dòng → thanh hành động: Lưu tất cả / Bỏ qua tất cả / Phân tích lại.
- Mobile: thẻ gồm điểm, tiêu đề, công ty, lương, 3 tag.

### 4.3. Thêm JD (Dialog, phím `N`)
- 3 tab: **Dán text** · **URL** · **Ảnh** (kéo thả / dán Ctrl+V / chọn file; xem trước ảnh).
- Nút "Phân tích" → tiến trình theo bước → xong chuyển tới chi tiết JD.
- Trùng JD → thông báo "JD này đã có (đã thêm ngày …)" + nút mở.

### 4.4. Chi tiết JD (`/jobs/:id`)
```
┌───────────────────────────────────────────────┬──────────────────────┐
│ Backend Engineer (Python)                     │  ┌──────────────┐    │
│ Công ty ABC · Cầu Giấy · Hybrid · Middle     │  │     86       │    │
│ 25–35 tr/tháng · Đăng 2 ngày trước · LinkedIn │  │   Rất hợp    │    │
│ [Lưu] [Đã apply] [Chuẩn bị PV] [Mock PV] [⋯]  │  └──────────────┘    │
├───────────────────────────────────────────────┤ Điểm thành phần:     │
│ Tóm tắt (AI)                                  │ Kỹ năng   32/40 ████ │
│ ...                                           │ Lương     20/20 ████ │
│ Kỹ năng yêu cầu  ✓python ✓postgresql ✗kafka   │ Level     15/15 ████ │
│ Kỹ năng ưu tiên  ✓react ✗aws                  │ Địa điểm  10/10      │
│ 🟢 Green flags   🔴 Red flags (kèm trích dẫn) │ Công ty    5/10      │
│ Phân tích phù hợp: Điểm mạnh / Thiếu / Lời    │ Red flag  -5         │
│ khuyên / Nên apply?                           │                      │
│ ▸ JD gốc (thu gọn)                            │ Lịch sử trạng thái   │
└───────────────────────────────────────────────┴──────────────────────┘
```
- Kỹ năng: ✓ (bạn có, xanh) / ✗ (thiếu, đỏ nhạt) so với profile.
- Red flag hiển thị trích dẫn nguyên văn từ JD khi hover.

### 4.5. Tracker (`/tracker`)
- Kanban 7 cột theo trạng thái; kéo thả đổi trạng thái (optimistic update, hoàn tác bằng toast "Hoàn tác").
- Thẻ: công ty, vị trí, điểm, ngày ở trạng thái hiện tại (đỏ nếu > 14 ngày không cập nhật), bước tiếp theo + ngày.
- Chuyển sang dạng bảng bằng nút toggle. Trên cùng: phễu mini (Saved → Applied → Screening → Interview → Offer) với tỉ lệ chuyển đổi.

### 4.6. Thị trường (`/market`)
- Bộ lọc thời gian: 4 / 8 / 12 tuần. Bộ lọc vai trò.
- Bar chart ngang: top 20 kỹ năng (% JD có yêu cầu); màu khác cho kỹ năng bạn đã có.
- Line chart: xu hướng 5 kỹ năng chọn được theo tuần.
- Donut: onsite/hybrid/remote. Bar: product/outsource/startup.
- Thẻ "Nên học tiếp": 3 kỹ năng xuất hiện nhiều nhất mà bạn còn thiếu, kèm % JD điểm ≥ 65 cần nó.

### 4.7. Lương (`/salary`)
- Box/bar chart lương theo level (P25 / P50 / P75), lọc theo kỹ năng.
- Thẻ **"Giá thị trường của bạn"**: dựa trên level + kỹ năng của profile → khoảng P25–P75 + số JD làm căn cứ (n). n < 15 → cảnh báo "ít dữ liệu".
- Mục **"Chuẩn bị đàm phán"** (khi có offer): nhập offer → so với thị trường → kịch bản đàm phán do AI gợi ý.

### 4.8. Câu chuyện (`/stories`)
- Lưới thẻ story (tiêu đề, dự án, tags, số lần được dùng trong chuẩn bị PV).
- Editor STAR: 4 ô lớn (Situation / Task / Action / Result) + Metrics + Tech + Tags + đính kèm ảnh/ghi âm.
- Đánh giá chất lượng story bằng AI: thiếu số liệu? thiếu "tôi"? quá dài? (gợi ý, không tự sửa).

### 4.9. Chuẩn bị phỏng vấn (`/jobs/:id/prep`)
- Danh sách 10 câu hỏi dạng accordion, nhóm theo loại (Kỹ thuật / Hành vi / Sản phẩm-C-level).
- Mỗi câu: lý do hay bị hỏi · gợi ý trả lời · chip "Nguồn: Story #3" (click mở story) · câu chưa có story → viền vàng + nút "Tạo story".
- Nút "Luyện câu này bằng giọng nói" → mở mock interview chỉ với câu đó.
- Nút "Xuất PDF / In".

### 4.10. Mock interview (`/mock/:sessionId`)
```
┌─────────────────────────────────────────────────────────────┐
│ Mock PV · Công ty ABC · vai: CTO · Tiếng Việt   ⏱ 12:30   │
│                                                             │
│  🤖 Bạn hãy mô tả sản phẩm gần nhất bạn đã làm…   🔊        │
│                      Dạ, sản phẩm gần nhất là … 🧑           │
│  🤖 Con số đó đo bằng cách nào?                    🔊        │
│                                                             │
│               ┌──────────────────────────┐                  │
│               │  🎤  Giữ SPACE để nói     │  [⌨ gõ thay]    │
│               └──────────────────────────┘                  │
│        ▁▂▅▇▅▂▁  (sóng âm khi đang ghi)                       │
│ [Kết thúc & chấm điểm]                                      │
└─────────────────────────────────────────────────────────────┘
```
- Trạng thái nút micro rõ ràng: Sẵn sàng · Đang nghe (đỏ, sóng âm) · Đang chuyển giọng nói · AI đang trả lời (tắt micro).
- Trước buổi: chọn vai (CTO / Tech Lead / HR), ngôn ngữ (VI/EN), số câu, giọng đọc, tốc độ đọc.
- Sau buổi: bảng điểm rubric (radar chart 5 tiêu chí), 3 điểm cần cải thiện, transcript có thể nghe lại từng lượt, so sánh với buổi trước.

### 4.11. Tiến độ của tôi (`/me`)
- KPI cá nhân (mục 16 trong docs/design.md): thời gian xử lý JD, tỉ lệ đồng ý với gợi ý, phễu ứng tuyển, điểm mock theo thời gian, kỹ năng đã bổ sung, chi phí AI.
- Mỗi chỉ số: giá trị hiện tại · mục tiêu · sparkline 8 tuần · trạng thái (đạt/chưa).

### 4.12. Cài đặt (`/settings`)
- Profile (CV, kỹ năng + mức 1–5, lương mong muốn, địa điểm, loại công ty, dealbreakers).
- Trọng số chấm điểm (slider, xem trước ảnh hưởng lên 10 JD gần nhất).
- Nguồn dữ liệu (Gmail IMAP: trạng thái kết nối, lần lấy gần nhất, nút chạy ngay).
- AI: giới hạn chi phí/ngày, model cho từng tác vụ (chỉ đọc), version prompt đang dùng.
- Giọng nói: giọng đọc, tốc độ, model STT.

## 5. UI Definition of Done
- [ ] Đúng bố cục mục 4, chỉ dùng token mục 2.
- [ ] Đủ loading / empty / error.
- [ ] Screenshot Playwright 1280 & 375 × light & dark, đã được `ui-reviewer` APPROVE.
- [ ] Điều hướng được bằng bàn phím; phím tắt của màn hình hoạt động.
- [ ] Không có lỗi/cảnh báo trong console trình duyệt.
