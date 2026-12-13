<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Services\AccountFacade;
use App\Services\AdminMfaChallengeService;
use App\Services\RegistrationOtpService;
use App\Support\BrowserSession;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    private AccountFacade $accountFacade;

    public function __construct(
        AccountFacade $accountFacade,
        private RegistrationOtpService $registrationOtp,
        private AdminMfaChallengeService $mfaChallenges
    ) {
        $this->accountFacade = $accountFacade;
    }

    public function register(RegisterRequest $request): JsonResponse
    {
        return response()->json($this->registrationOtp->start($request->validated()), 202);
    }

    private function registrationInput(Request $request, bool $verify): array
    {
        $rules = [
            'email' => ['required', 'string', 'email', 'max:150'],
            'registration_id' => ['required', 'string', 'regex:/\A[a-f0-9]{64}\z/'],
        ];
        if ($verify) {
            $rules['otp'] = ['required', 'string', 'regex:/\A[0-9]{6}\z/'];
        }
        $data = $request->validate($rules);
        $data['email'] = strtolower(trim($data['email']));

        return $data;
    }

    public function resendRegistration(Request $request): JsonResponse
    {
        $data = $this->registrationInput($request, false);

        return response()->json($this->registrationOtp->resend($data['email'], $data['registration_id']));
    }

    public function verifyRegistration(Request $request): JsonResponse
    {
        $data = $this->registrationInput($request, true);
        try {
            $user = $this->registrationOtp->verify($data['email'], $data['registration_id'], $data['otp']);
        } catch (UniqueConstraintViolationException) {
            return response()->json(['message' => 'Email or University ID already exists.'], 422);
        }

        return response()->json(['message' => 'Registration successful.', 'user' => $user], 201);
    }

    public function login(
        LoginRequest $request
    ): JsonResponse {
        $browser = BrowserSession::requested($request);
        $result = $this->accountFacade->login(
            $request->validated(),
            $request->ip(),
            $browser
        );

        return $this->loginResponse($request, $result);
    }

    public function resendMfaEmail(Request $request): JsonResponse
    {
        $data = $this->mfaInput($request);
        return $this->loginResponse($request, $this->mfaChallenges->resendEmail(
            $data['challenge_id'], BrowserSession::requested($request)
        ));
    }

    public function verifyMfaEmail(Request $request): JsonResponse
    {
        $data = $this->mfaInput($request, ['otp' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']]);
        return $this->loginResponse($request, $this->mfaChallenges->verifyEmail(
            $data['challenge_id'], BrowserSession::requested($request), $data['otp']
        ));
    }

    public function completeMfa(Request $request): JsonResponse
    {
        $data = $this->mfaInput($request, [
            'code' => ['required', 'string', 'max:64'],
            'recovery' => ['sometimes', 'boolean'],
        ]);
        return $this->loginResponse($request, $this->accountFacade->completeAdminMfa(
            $data['challenge_id'], BrowserSession::requested($request), $data['code'], (bool) ($data['recovery'] ?? false)
        ));
    }

    private function mfaInput(Request $request, array $rules = []): array
    {
        return $request->validate([
            'challenge_id' => ['required', 'string', 'regex:/\A[a-f0-9]{64}\z/'],
        ] + $rules);
    }

    private function loginResponse(Request $request, array $result): JsonResponse
    {
        $browser = BrowserSession::requested($request);
        $remember = $result['_remember'] ?? $request->boolean('remember_me');
        unset($result['_remember']);
        $status = $result['status'];

        unset($result['status']);
        $token = null;
        if ($browser && $status === 200) {
            $token = $result['token'];
            unset($result['token'], $result['token_type']);
            $result['session_id'] = BrowserSession::id($token);
        }

        $response = response()->json(
            $result,
            $status
        );

        if ($token !== null) {
            BrowserSession::revokePrevious($request);
            BrowserSession::issue($request, $response, $token, $remember);
        }
        $response->header('Cache-Control', 'no-store, private');

        if ($status === 429 && isset($result['retry_after'])) {
            $response->header(
                'Retry-After',
                (string) $result['retry_after']
            );
        }

        return $response;
    }

    public function logout(
        Request $request
    ): JsonResponse {
        $this->accountFacade->logout(
            $request->user()
        );

        return response()->json([
            'message' => 'Logout successful.',
        ], 200);
    }
}
