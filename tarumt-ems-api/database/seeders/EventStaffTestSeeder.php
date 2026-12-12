<?php

namespace Database\Seeders;

use App\Models\Event;
use App\Models\EventCategory;
use App\Models\EventStaff;
use App\Models\Role;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class EventStaffTestSeeder extends Seeder
{
    public function run(): void
    {
        $organizerRole = Role::firstOrCreate(['name' => 'organizer'], ['description' => 'Event Organizer']);
        $studentRole   = Role::firstOrCreate(['name' => 'student'], ['description' => 'Student Participant']);

        // 1. Ensure main dev organizer exists
        $mainOrganizer = User::firstOrCreate(
            ['email' => 'organizer@tarumt.edu.my'],
            [
                'role_id'       => $organizerRole->id,
                'full_name'     => 'Lim Wei Jie (Organizer)',
                'university_id' => '24WMR12345',
                'faculty'       => 'FOCS',
                'password'      => Hash::make('password123'),
            ]
        );

        // 2. Extra Organizers (for co-organizer / series transfer testing)
        User::firstOrCreate(
            ['email' => 'organizer2@tarumt.edu.my'],
            [
                'role_id'       => $organizerRole->id,
                'full_name'     => 'Mei Ling (Organizer 2)',
                'university_id' => '24WMR12346',
                'faculty'       => 'FAFB',
                'password'      => Hash::make('password123'),
            ]
        );

        User::firstOrCreate(
            ['email' => 'organizer3@tarumt.edu.my'],
            [
                'role_id'       => $organizerRole->id,
                'full_name'     => 'Ahmad Faiz (Organizer 3)',
                'university_id' => '24WMR12347',
                'faculty'       => 'FOET',
                'password'      => Hash::make('password123'),
            ]
        );

        // 3. Student applicants for Event Staff testing
        $students = [
            [
                'email'         => 'student1@tarumt.edu.my',
                'full_name'     => 'Tan Jia Hao',
                'university_id' => '24WMR20001',
                'faculty'       => 'FOCS',
                'message'       => 'Experienced in AV setup and registration desk check-in.',
            ],
            [
                'email'         => 'student2@tarumt.edu.my',
                'full_name'     => 'Nurul Aina',
                'university_id' => '24WMR20002',
                'faculty'       => 'FCCI',
                'message'       => 'Happy to assist with crowd ushering and logistics.',
            ],
            [
                'email'         => 'student3@tarumt.edu.my',
                'full_name'     => 'Wong Zi Xuan',
                'university_id' => '24WMR20003',
                'faculty'       => 'FAFB',
                'message'       => 'Can help manage equipment distribution and teardown.',
            ],
            [
                'email'         => 'student4@tarumt.edu.my',
                'full_name'     => 'Siti Aishah',
                'university_id' => '24WMR20004',
                'faculty'       => 'FOCS',
                'message'       => 'Volunteering for QR attendance scanning.',
            ],
        ];

        $studentUsers = [];
        foreach ($students as $s) {
            $studentUsers[] = [
                'user' => User::firstOrCreate(
                    ['email' => $s['email']],
                    [
                        'role_id'       => $studentRole->id,
                        'full_name'     => $s['full_name'],
                        'university_id' => $s['university_id'],
                        'faculty'       => $s['faculty'],
                        'password'      => Hash::make('password123'),
                    ]
                ),
                'message' => $s['message'],
            ];
        }

        // 4. Ensure an approved/published event owned by mainOrganizer exists
        $category = EventCategory::firstOrCreate(
            ['name' => 'Workshop & Seminar'],
            ['description' => 'Tech talks, industry sharing, and hands-on workshops.']
        );

        $event = Event::where('organizer_id', $mainOrganizer->id)
            ->whereIn('status', ['approved', 'published'])
            ->first();

        if (!$event) {
            $start = Carbon::now()->addDays(7)->setTime(9, 0, 0);
            $event = Event::create([
                'organizer_id'          => $mainOrganizer->id,
                'category_id'           => $category->id,
                'title'                 => 'TARUMT Tech Innovation Day (Staff Test Event)',
                'description'           => 'Annual campus technology showcase and hands-on coding workshop for students.',
                'requires_registration' => true,
                'max_capacity'          => 150,
                'registration_deadline' => Carbon::now()->addDays(5)->setTime(17, 0, 0),
                'status'                => 'approved',
            ]);

            $event->schedules()->create([
                'session_title'         => 'Main Hall Session',
                'setup_start_datetime'  => $start->copy()->subHour(),
                'start_datetime'        => $start,
                'end_datetime'          => $start->copy()->addHours(4),
                'teardown_end_datetime' => $start->copy()->addHours(5),
                'notes'                 => 'Setup begins 1 hour prior.',
            ]);
        }

        // 5. Seed pending staff applications (plus 1 approved so Revoke is also testable)
        foreach ($studentUsers as $index => $entry) {
            $isApprovedSample = $index === 3;

            EventStaff::firstOrCreate(
                [
                    'event_id' => $event->id,
                    'user_id'  => $entry['user']->id,
                ],
                [
                    'status'     => $isApprovedSample ? 'approved' : 'pending',
                    'message'    => $entry['message'],
                    'decided_by' => $isApprovedSample ? $mainOrganizer->id : null,
                    'decided_at' => $isApprovedSample ? now() : null,
                ]
            );
        }
    }
}
