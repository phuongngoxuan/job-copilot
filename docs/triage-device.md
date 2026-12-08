# Thiết bị triage vật lý — T-029

> Phần cứng do **chủ nhân tự mua và lắp** (agent không mua, không có thân thể để lắp).
> Phần mềm (API + firmware) do agent viết, test được mà không cần phần cứng thật.

## 1. Mua gì (ước tính, kiểm tra giá thật khi mua)

| Linh kiện | Việt Nam gọi là | Giá tham khảo | Mua ở |
|---|---|---|---|
| ESP32 DevKit (WROOM-32) | "ESP32 devkit v1" | 120–180k | Hshop, ICDayRoi, Shopee |
| Màn hình OLED 0.96" SSD1306 I2C 128x64 | "màn hình OLED I2C" | 40–70k | như trên |
| Nút bấm 6x6mm x3 | "nút nhấn tactile" | 10–15k | như trên |
| Breadboard + dây cắm | "breadboard + dây jumper" | 30–50k | như trên |
| Cáp USB-A → Micro-USB (nạp nguồn + firmware) | | 20–30k | thường có sẵn |
| **Tổng** | | **~220–345k** | |

## 2. Nối dây (ASCII — không cần hàn, cắm breadboard)

```
ESP32                         OLED SSD1306 (I2C)
  3V3  ───────────────────────  VCC
  GND  ───────────────────────  GND
  GPIO21 (SDA) ─────────────────  SDA
  GPIO22 (SCL) ─────────────────  SCL

ESP32                         3 nút bấm (mỗi nút: 1 chân nối GPIO, 1 chân nối GND)
  GPIO32 ── [nút "Nộp đơn"]  ── GND
  GPIO33 ── [nút "Bỏ qua"]   ── GND
  GPIO25 ── [nút "Điểm sai"] ── GND
```
Dùng `INPUT_PULLUP` trong firmware (có sẵn trong ESP32, không cần điện trở ngoài) — nút bấm nối GND trực tiếp,
đọc `LOW` = đang bấm.

## 3. Luồng hoạt động

```
Mỗi 60s:  ESP32 --GET--> http://<ip-máy-chủ>:8000/api/jobs/triage-queue
                          <-- [{id, company, title, score}, ...] (JSON, top 1 JD chưa triage)
          Hiện lên OLED: tên công ty + điểm

Khi bấm nút: ESP32 --POST--> http://<ip-máy-chủ>:8000/api/jobs/{id}/triage
                              {"action": "apply" | "skip" | "score_wrong"}
             Lấy JD kế tiếp trong hàng đợi, hiện lên màn hình.
```
Chạy trong mạng nhà (không mở ra internet) — dùng `APP_PASSWORD` sẵn có của backend qua header `Authorization`.

## 4. Nạp firmware

1. Cài **Arduino IDE** (miễn phí) + board "ESP32 Dev Module" (Tools → Board → Boards Manager → tìm "esp32").
2. Thư viện cần: `Adafruit_SSD1306`, `Adafruit_GFX`, `ArduinoJson`, `HTTPClient` (có sẵn trong ESP32 core).
3. Mở `backend/firmware/triage_device/triage_device.ino`, sửa `WIFI_SSID`, `WIFI_PASSWORD`, `SERVER_HOST`
   ở đầu file thành WiFi và IP máy bạn (`ipconfig` trên Windows để xem IP).
4. Cắm ESP32 qua USB, chọn đúng cổng COM, bấm Upload.

## 5. Vì sao thiết bị này đáng làm (không phải chỉ cho vui)

Dữ liệu từ các nút bấm nạp vào `evals/dataset/labeled_jds.jsonl` (T-034/T-035) — tập nhãn mà
`docs/design.md` mục 8.5 gọi là "điểm khác biệt lớn nhất" của dự án. Bấm nút khi đang rảnh tay
nhanh hơn mở web, nên tạo thêm nhãn mà ít tốn công — giúp đo và cải thiện chất lượng chấm điểm AI
theo đúng gu thật của bạn.
