<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route-level role gate: `->middleware('role:organizer,admin')`.
 *
 * Coarse on purpose — it answers "is this kind of account ever allowed on
 * this part of the API?". The fine-grained question ("is this *your*
 * event?") is still answered per request by the policies, so a student is
 * stopped here before any event lookup, and an organizer is still stopped
 * by RegistrationPolicy/AttendancePolicy on someone else's event.
 */
class EnsureUserHasRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $role = $request->user()?->role?->name;

        if (! in_array($role, $roles, true)) {
            return response()->json(['message' => 'Your account type does not have access to this.'], 403);
        }

        return app(EnsureAdminMfaVerified::class)->handle($request, $next);
    }
}
