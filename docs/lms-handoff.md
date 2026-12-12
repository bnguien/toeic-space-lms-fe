# Cấp tài khoản và ghi danh

Frontend gọi YARP qua các prefix `/identity`, `/classroom`, `/content`, `/assessment` và `/notification`. Mỗi service sở hữu database riêng. Classroom giữ bản sao thông tin học viên qua RabbitMQ. Vai trò học viên trong API hiện là `User`.

| Thao tác                   | Gateway API                                                  | Kết quả                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Admin cấp tài khoản        | POST /identity/api/v1/admin/users                            | Tạo tài khoản PendingActivation và trả user, activationEmailSent                                                                          |
| Admin cấp lại mật khẩu tạm | POST /identity/api/v1/admin/users/{userId}/resend-activation | Thu hồi mật khẩu tạm và phiên đổi mật khẩu cũ. Chờ 60 giây, tối đa 5 lần cấp lại trong 24 giờ cho mỗi tài khoản                           |
| Người dùng kích hoạt       | POST /identity/api/auth/activate-account                     | Nhận token, newPassword, confirmPassword. Trả 204 khi hoàn tất                                                                            |
| Đăng nhập                  | POST /identity/api/auth/login                                | Với mật khẩu tạm, trả HTTP 200 gồm requiresPasswordChange=true và activationToken. Với tài khoản Active, trả phiên đăng nhập thông thường |

Email cấp tài khoản chứa mật khẩu tạm, mặc định có hiệu lực 24 giờ. Khi login trả requiresPasswordChange, FE giữ activationToken trong bộ nhớ, mở form đặt mật khẩu và gửi activationToken trong trường token của activate-account. Phiên này có hiệu lực tối đa 10 phút. Sau HTTP 204, quay về đăng nhập bằng mật khẩu mới. Nếu activationEmailSent=false, Admin có thể cấp lại sau thời gian chờ. Các liên kết kích hoạt của phiên bản cũ hết hiệu lực khi nâng cấp. Admin cần cấp mật khẩu tạm cho các tài khoản đó.

## Ghi danh

Admin chọn học viên trong tab Học viên của lớp, xem cảnh báo lịch học rồi xác nhận. Classroom kiểm tra vai trò, điều kiện tham gia, sĩ số và ghi danh trùng. Kết quả hàng loạt gồm mã và thông báo cho từng dòng. Quan hệ lớp học thuộc Classroom. Identity giữ nguyên StudentId khi kích hoạt.

## Triển khai

Cấu hình SMTP và kiểm tra hộp thư nhận trước khi mở cấp tài khoản. ACTIVATION_LIFETIME_HOURS mặc định 24. Cần triển khai frontend và backend cùng phiên bản.

Các cột Users.Status và UserTokens.Type lưu tên enum dưới dạng chuỗi. Việc thêm PendingActivation và Activation sử dụng schema hiện hữu. Không thể phân loại tài khoản đang dùng mật khẩu tạm chỉ từ hash. Cần đối chiếu danh sách do trung tâm xác nhận trước khi chuyển tài khoản cũ. Giữ tài khoản đang hoạt động và dữ liệu lịch sử khi nâng cấp.

Trước khi ngừng dịch vụ cũ, lưu bản sao database, đối chiếu giao dịch còn chờ, xử lý hết outbox và queue cũ. Giữ volume độc lập cho tới khi trung tâm duyệt chính sách lưu trữ. Tránh chạy docker compose down -v.

## C4 Container

```mermaid
flowchart TD
    Portal["Admin, Teacher và Student Portal"] --> Gateway["YARP Gateway"]
    Gateway --> Identity
    Gateway --> Classroom
    Gateway --> Assessment
    Gateway --> Content
    Gateway --> Notification
    Identity --> IDB[("Identity MySQL")]
    Classroom --> CDB[("Classroom MySQL")]
    Assessment --> ADB[("Assessment MySQL")]
    Content --> TDB[("Content MySQL")]
    Notification --> NDB[("Notification MySQL")]
    Identity --> SMTP
    Identity --> Bus["RabbitMQ"]
    Classroom --> Bus
    Bus --> Notification
    Bus --> Classroom
    Content --> R2["Cloudflare R2"]
    Notification --> Hub["SignalR"]
    Hub --> Portal
```

## C4 Component — Identity

```mermaid
flowchart TD
    AdminUsersController --> CreateUserHandler
    AdminUsersController --> ResendActivationHandler
    AuthController --> ActivateAccountHandler
    CreateUserHandler --> Users["UserRepository"]
    CreateUserHandler --> AccountActivation
    ResendActivationHandler --> AccountActivation
    ActivateAccountHandler --> AccountActivation
    AccountActivation --> Users
    AccountActivation --> Mail["SmtpEmailSender"]
    AccountActivation --> Db["IdentityDbContext"]
    Users --> Db
    Db --> Outbox["Identity outbox"]
```

## ERD cho tài khoản và ghi danh

```mermaid
erDiagram
    Users ||--o{ UserTokens : owns
    Classes ||--o{ ClassEnrollments : contains
    Users {
        guid Id PK
        string Role
        string Status
        datetime EmailVerifiedAt
    }
    UserTokens {
        guid UserId FK
        string Type
        string TokenHash UK
        datetime ExpiresAt
        datetime UsedAt
    }
    ClassEnrollments {
        guid Id PK
        guid ClassId FK
        guid StudentId
        string Status
        guid EnrolledBy
        datetime EnrolledAt
    }
```

ClassEnrollments.StudentId tham chiếu logic đến Users.Id qua định danh do Identity cấp. Hai bảng thuộc hai database độc lập.

## Trình tự nghiệp vụ

```mermaid
sequenceDiagram
    actor Admin
    participant Identity
    participant Classroom
    participant Notification
    actor Student
    Admin->>Identity: Cấp tài khoản
    Identity-->>Student: Email chứa mật khẩu tạm
    Identity-->>Classroom: StudentChanged qua outbox
    par Ghi danh
        Admin->>Classroom: Xem xung đột và xác nhận danh sách
        Classroom-->>Admin: Kết quả từng học viên
        Classroom-->>Notification: StudentEnrolled qua outbox
    and Kích hoạt
        Student->>Identity: Đăng nhập bằng mật khẩu tạm
        Identity-->>Student: Token đổi mật khẩu lần đầu
        Student->>Identity: Token và mật khẩu mới
        Identity-->>Student: Hoàn tất kích hoạt
    end
    Student->>Identity: Đăng nhập
    Student->>Classroom: Xem các lớp đã ghi danh
    Student->>Notification: Xem thông báo trong LMS
```

## Ma trận phân quyền nghiệp vụ

| Nghiệp vụ                | Admin               | Teacher                                 | Student                                       |
| ------------------------ | ------------------- | --------------------------------------- | --------------------------------------------- |
| Cấp và quản lý tài khoản | Theo quyền quản trị | Hồ sơ cá nhân                           | Hồ sơ cá nhân                                 |
| Ghi danh, rút khỏi lớp   | Quản lý danh sách   | Xem lớp phụ trách                       | Xem lớp đang tham gia                         |
| Tài liệu và lịch         | Theo quyền quản trị | Lớp được phân công                      | Theo ghi danh và phạm vi công bố              |
| Bài thi và sổ điểm       | Theo quyền quản trị | Giao bài và công bố trong lớp phụ trách | Làm bài được giao và xem kết quả được công bố |

Admin có thể khoá tài khoản (Suspended) hoặc ngừng hoạt động (Inactive). Refresh token bị thu hồi. Các API kiểm tra JWT cục bộ có thể chấp nhận access token còn hạn, mặc định 15 phút trong Compose. Việc sử dụng mỗi tài khoản cũ cần được xác nhận trước khi chuyển đổi thủ công.

Migration Content `20261211063832_RetireCourseCommerce` lưu giá hiện tại vào LegacyCoursePrices và đổi tên ba bảng lịch sử sang tiền tố Legacy. EF ngừng ánh xạ các bảng này. Trước khi áp dụng, sao lưu Content, dừng các phiên bản ứng dụng có thể ghi giá và đối chiếu số bản ghi sau nâng cấp. MySQL thực hiện DDL với implicit commit, nên khi gián đoạn cần đối chiếu từng bảng trước khi chạy lại. Database của dịch vụ thu phí cũ được giữ độc lập.

Migration Classroom `AddClassCapacity` thêm MaxStudents. Lớp mới mặc định 30 chỗ, Admin có thể thay đổi. Với lớp đang vận hành, migration lấy giá trị lớn hơn giữa 30 và số học viên đang tham gia. Khi đã gán phòng mặc định, giới hạn ghi danh là số nhỏ hơn giữa sĩ số tối đa của lớp và sức chứa phòng.
