{{--
  Author: TAN LI JUN
  Module: Module 1 - Account Management
--}}<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">

    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Administrator MFA Verification Code</title>
</head>

<body style="
    margin: 0;
    padding: 0;
    background-color: #f0f3f7;
    font-family: Arial, Helvetica, sans-serif;
    color: #233d49;
">

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
        style="background-color: #f0f3f7;">

        <tr>
            <td align="center" style="padding: 40px 12px;">

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="
                       max-width: 600px;
                       background-color: #ffffff;
                       border-radius: 14px;
                       border: 1px solid #e2e8f0;
                   ">

                    <!-- Brand Colour Bar -->

                    <tr>
                        <td>
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">

                                <tr>
                                    <td width="75%" height="6" bgcolor="#00688D">
                                    </td>

                                    <td width="25%" height="6" bgcolor="#DF1021">
                                    </td>
                                </tr>

                            </table>
                        </td>
                    </tr>

                    <!-- TAR UMT EMS Logo -->

                    <tr>
                        <td align="center" style="padding: 32px 24px 24px;">

                            @if (is_file(resource_path('images/tarumt-ems-logo.png')))

                                @php
    $logoPart = new \Symfony\Component\Mime\Part\DataPart(
        new \Symfony\Component\Mime\Part\File(
            resource_path('images/tarumt-ems-logo.png')
        ),
        'tarumt-ems-logo.png',
        'image/png'
    );

    $logoPart->asInline();

    $logoCid = $logoPart->getContentId();

    $message->getSymfonyMessage()->addPart($logoPart);
@endphp

<img src="cid:{{ $logoCid }}"
                                    alt="TAR UMT EMS" width="240" style="
                                            display: block;
                                            width: 240px;
                                            max-width: 100%;
                                            height: auto;
                                            border: 0;
                                        ">

                            @else

                                <div style="
                                        font-size: 28px;
                                        font-weight: bold;
                                        color: #00688D;
                                    ">
                                    TAR UMT

                                    <span style="color: #DF1021;">
                                        EMS
                                    </span>
                                </div>

                                <p style="
                                        font-size: 11px;
                                        color: #64748b;
                                        letter-spacing: 1px;
                                    ">
                                    EVENT MANAGEMENT SYSTEM
                                </p>

                            @endif

                        </td>
                    </tr>

                    <!-- Divider -->

                    <tr>
                        <td style="padding: 0 32px;">
                            <div style="
                            border-top: 1px solid #e2e8f0;
                        "></div>
                        </td>
                    </tr>

                    <!-- Main Heading -->

                    <tr>
                        <td align="center" style="padding: 32px 24px 16px;">

                            <div style="
                            color: #00688D;
                            font-size: 12px;
                            font-weight: bold;
                            letter-spacing: 2px;
                        ">
                                ACCOUNT SECURITY
                            </div>

                            <h1 style="
                            margin: 16px 0 0;
                            font-size: 28px;
                            line-height: 1.3;
                            color: #233d49;
                        ">
                                Verify Your Identity
                            </h1>

                            <p style="
                            margin: 12px 0 0;
                            font-size: 14px;
                            color: #64748b;
                        ">
                                Multi-Factor Authentication Setup
                            </p>

                        </td>
                    </tr>

                    <!-- Greeting -->

                    <tr>
                        <td style="padding: 16px 32px;">

                            <p style="
                            margin: 0 0 16px;
                            font-size: 16px;
                            font-weight: bold;
                            color: #233d49;
                        ">
                                Hello, Administrator!
                            </p>

                            <p style="
                            margin: 0;
                            color: #475569;
                            font-size: 15px;
                            line-height: 1.8;
                        ">
                                We received a request to set up multi-factor authentication for your TAR UMT EMS administrator account.

                                Enter the verification code below to continue setting up your authenticator.
                            </p>

                        </td>
                    </tr>

                    <!-- OTP Code -->

                    <tr>
                        <td style="padding: 16px 32px;">

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="
                                   background-color: #f5f8fb;
                                   border: 1px solid #dbe5ec;
                                   border-radius: 12px;
                               ">

                                <tr>
                                    <td align="center" style="padding: 28px 12px;">

                                        <p style="
                                        margin: 0 0 20px;
                                        color: #64748b;
                                        font-size: 12px;
                                        font-weight: bold;
                                        letter-spacing: 1px;
                                    ">
                                            YOUR VERIFICATION CODE
                                        </p>

                                        <div style="
                                        font-family: 'Courier New',monospace;
                                        font-size: 36px;
                                        font-weight: bold;
                                        letter-spacing: 5px;
                                        color: #00688D;
                                        line-height: 1.5;
                                        white-space: nowrap;
                                    ">
                                            {{ $otp }}
                                        </div>

                                        <p style="
                                        margin: 16px 0 0;
                                        color: #64748b;
                                        font-size: 13px;
                                    ">
                                            This code expires within

                                            <strong style="color: #00688D;">
                                                5 minutes or when your setup session expires.
                                            </strong>
                                        </p>

                                    </td>
                                </tr>

                            </table>

                        </td>
                    </tr>

                    <!-- Security Reminder -->

                    <tr>
                        <td style="padding: 12px 32px 20px;">

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="
                                   background-color: #fff7ed;
                                   border-left: 4px solid #f59e0b;
                                   border-radius: 6px;
                               ">

                                <tr>
                                    <td style="padding: 16px;">

                                        <p style="
                                        margin: 0 0 8px;
                                        color: #9a3412;
                                        font-size: 14px;
                                        font-weight: bold;
                                    ">
                                            Security Reminder
                                        </p>

                                        <p style="
                                        margin: 0;
                                        color: #9a3412;
                                        font-size: 13px;
                                        line-height: 1.7;
                                    ">
                                            Never share your verification
                                            code with anyone, including
                                            our support team.

                                            This code is intended for
                                            one-time use only.
                                        </p>

                                    </td>
                                </tr>

                            </table>

                        </td>
                    </tr>

                    <!-- Unrequested MFA Setup -->

                    <tr>
                        <td style="padding: 0 32px 24px;">

                            <p style="
                            margin: 0;
                            color: #64748b;
                            font-size: 14px;
                            line-height: 1.8;
                        ">
                                If you did not request MFA setup, do not share this code and contact the system administrator.
                            </p>

                            <p style="
                            margin: 24px 0 4px;
                            font-size: 14px;
                            color: #475569;
                        ">
                                Best regards,
                            </p>

                            <p style="
                            margin: 0;
                            font-weight: bold;
                            font-size: 15px;
                            color: #00688D;
                        ">
                                TAR UMT EMS Team
                            </p>

                        </td>
                    </tr>

                    <!-- Email Footer -->

                    <tr>
                        <td align="center" style="
                            background-color: #f8fafc;
                            border-top: 1px solid #e2e8f0;
                            padding: 24px;
                        ">

                            <p style="
                            margin: 0 0 8px;
                            font-size: 12px;
                            color: #64748b;
                            line-height: 1.6;
                        ">
                                This is an automated email.
                                Please do not reply.
                            </p>

                            <p style="
                            margin: 0;
                            font-size: 11px;
                            color: #94a3b8;
                            line-height: 1.6;
                        ">
                                Tunku Abdul Rahman University of Management and Technology
                                <br>
                                Event Management System
                            </p>

                        </td>
                    </tr>

                    <!-- Bottom Brand Bar -->

                    <tr>
                        <td height="4" bgcolor="#DF1021">
                        </td>
                    </tr>

                </table>

                <!-- Copyright -->

                <p style="
                margin: 24px 0 0;
                font-size: 11px;
                color: #94a3b8;
                line-height: 1.6;
            ">
                    &copy; {{ date('Y') }}
                    TAR UMT Event Management System.
                    <br>
                    All rights reserved.
                </p>

            </td>
        </tr>

    </table>

</body>

</html>
