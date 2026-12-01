---
name: explain-back
description: Tạo phần "Explain-back" cho PR — giải thích ngắn gọn thay đổi theo góc nhìn người học, liên hệ khái niệm phỏng vấn hay hỏi, và 3 câu hỏi để người dùng tự kiểm tra hiểu biết. Dùng trước khi mở mọi PR. Mục đích: người dùng (chủ repo) phải hiểu và giải thích được mọi dòng code agent viết.
---

# Explain-back

Người dùng là dev Node.js/React đang học Python và AI ứng dụng để đi phỏng vấn. Viết cho họ, bằng tiếng Việt, ngắn gọn.

Thêm vào cuối PR body:

```markdown
## 🎓 Explain-back

**Thay đổi này làm gì (3 câu):** ...

**Khái niệm chính:** (1–3 khái niệm, mỗi cái 1–2 câu, so sánh với Node/JS nếu có thể)
- vd. "Dependency injection trong FastAPI (`Depends`) ≈ middleware/DI container trong NestJS..."

**Quyết định & đánh đổi:** vì sao làm cách này, cách khác là gì, vì sao không chọn.

**Câu phỏng vấn có thể gặp:** 1 câu + gợi ý ý chính để trả lời.

**Tự kiểm tra (trả lời trong comment PR trước khi review cuối tuần):**
1. (câu hỏi về "vì sao")
2. (câu hỏi "nếu ... thì sao" — tình huống lỗi/scale)
3. (câu hỏi yêu cầu đọc 1 đoạn code cụ thể và dự đoán kết quả)
```

Không viết lý thuyết chung chung. Mọi ý phải gắn với code trong PR này.
