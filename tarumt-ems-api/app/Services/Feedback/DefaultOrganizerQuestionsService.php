<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Manages the fixed default Organizer Evaluation questions (Admin-editable) and
 *              ensures every completed event / feedback form has the standard organizer questions attached.
 */

namespace App\Services\Feedback;

use App\Models\Event;
use App\Models\FeedbackForm;
use App\Models\FeedbackQuestion;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class DefaultOrganizerQuestionsService
{
    private const CACHE_KEY = 'module5_default_organizer_questions_v1';

    /**
     * Built-in fallback standard TAR UMT Staff Organizer Evaluation questions.
     *
     * @return array<int, array<string, mixed>>
     */
    public function builtInDefaults(): array
    {
        return [
            [
                'question_text' => 'How effectively did the organizer manage event planning, schedule, and venue coordination?',
                'question_type' => 'rating',
                'options_json' => null,
                'is_required' => true,
            ],
            [
                'question_text' => "How would you rate the organizer's compliance with TAR UMT procedures and safety guidelines?",
                'question_type' => 'multiple_choice',
                'options_json' => ['Exceeds Expectations', 'Meets Expectations', 'Needs Minor Improvement', 'Unsatisfactory'],
                'is_required' => true,
            ],
            [
                'question_text' => 'Staff remarks and recommendations for the organizer:',
                'question_type' => 'text',
                'options_json' => null,
                'is_required' => false,
            ],
        ];
    }

    /**
     * Return the active default Organizer Evaluation questions (Admin-customized if saved, else built-in defaults).
     *
     * @return array<int, array<string, mixed>>
     */
    public function getDefaults(): array
    {
        $cached = Cache::get(self::CACHE_KEY);
        if (is_array($cached) && count($cached) > 0) {
            return $cached;
        }

        return $this->builtInDefaults();
    }

    /**
     * Ensure a feedback form has the standard Organizer Evaluation questions attached (if none exist yet).
     */
    public function ensureAttached(FeedbackForm $form): void
    {
        $hasOrganizerQuestions = FeedbackQuestion::where('form_id', $form->id)
            ->where('target_type', 'organizer')
            ->exists();

        if ($hasOrganizerQuestions) {
            return;
        }

        $order = 100;
        foreach ($this->getDefaults() as $q) {
            FeedbackQuestion::create([
                'form_id' => $form->id,
                'target_type' => 'organizer',
                'question_text' => $q['question_text'],
                'question_type' => $q['question_type'],
                'options_json' => $q['options_json'] ?? null,
                'is_required' => (bool) ($q['is_required'] ?? true),
                'display_order' => $order++,
            ]);
        }
    }

    /**
     * Ensure an event has a feedback form with the fixed default Organizer Evaluation questions attached.
     * When auto-provisioned, is_open defaults to false for Participant Event Feedback until the organizer
     * opens it, while Admin can immediately manage Organizer Evaluation questions and approved staff
     * can evaluate the organizer once the event has ended.
     */
    public function ensureFormForEvent(Event $event, bool $openForParticipants = false): FeedbackForm
    {
        $form = FeedbackForm::firstOrCreate(
            ['event_id' => $event->id],
            [
                'title' => "Post-Event Feedback: {$event->title}",
                'description' => 'Event participants evaluate the event; approved event staff evaluate the organizer.',
                'is_open' => $openForParticipants,
                'closes_at' => null,
            ]
        );

        $this->ensureAttached($form);

        return $form->fresh()->load('questions');
    }

    /**
     * Backwards-compatible alias for completed events.
     */
    public function ensureFormForCompletedEvent(Event $event): FeedbackForm
    {
        return $this->ensureFormForEvent($event, false);
    }

    /**
     * Save the Organizer Evaluation questions from a source form as the system-wide default template
     * and synchronize them onto all other feedback forms that do not yet have submitted organizer answers.
     *
     * @return array{template_count: int, synced_forms: int}
     */
    public function saveTemplateFromFormAndSync(FeedbackForm $sourceForm): array
    {
        $organizerQuestions = FeedbackQuestion::where('form_id', $sourceForm->id)
            ->where('target_type', 'organizer')
            ->orderBy('display_order')
            ->get();

        $template = $organizerQuestions->map(fn (FeedbackQuestion $q) => [
            'question_text' => $q->question_text,
            'question_type' => $q->question_type,
            'options_json' => $q->question_type === 'multiple_choice' ? $q->options_json : null,
            'is_required' => (bool) $q->is_required,
        ])->values()->all();

        if (empty($template)) {
            $template = $this->builtInDefaults();
        }

        Cache::forever(self::CACHE_KEY, $template);

        $syncedForms = 0;
        $otherForms = FeedbackForm::where('id', '!=', $sourceForm->id)->get();

        DB::transaction(function () use ($otherForms, $template, &$syncedForms) {
            foreach ($otherForms as $otherForm) {
                // Only replace organizer questions that have no recorded answers yet, or update in place safely
                $existing = FeedbackQuestion::where('form_id', $otherForm->id)
                    ->where('target_type', 'organizer')
                    ->orderBy('display_order')
                    ->get();

                $hasRecordedAnswers = $existing->contains(fn ($q) => $q->answers()->exists());
                if ($hasRecordedAnswers) {
                    // Update matching index questions in-place without deleting answered question IDs
                    foreach ($template as $idx => $tpl) {
                        if (isset($existing[$idx])) {
                            $existing[$idx]->update([
                                'question_text' => $tpl['question_text'],
                                'question_type' => $tpl['question_type'],
                                'options_json' => $tpl['options_json'],
                                'is_required' => $tpl['is_required'],
                                'display_order' => 100 + $idx,
                            ]);
                        } else {
                            FeedbackQuestion::create([
                                'form_id' => $otherForm->id,
                                'target_type' => 'organizer',
                                'question_text' => $tpl['question_text'],
                                'question_type' => $tpl['question_type'],
                                'options_json' => $tpl['options_json'],
                                'is_required' => $tpl['is_required'],
                                'display_order' => 100 + $idx,
                            ]);
                        }
                    }
                } else {
                    FeedbackQuestion::where('form_id', $otherForm->id)
                        ->where('target_type', 'organizer')
                        ->delete();

                    foreach ($template as $idx => $tpl) {
                        FeedbackQuestion::create([
                            'form_id' => $otherForm->id,
                            'target_type' => 'organizer',
                            'question_text' => $tpl['question_text'],
                            'question_type' => $tpl['question_type'],
                            'options_json' => $tpl['options_json'],
                            'is_required' => $tpl['is_required'],
                            'display_order' => 100 + $idx,
                        ]);
                    }
                }
                $syncedForms++;
            }
        });

        return [
            'template_count' => count($template),
            'synced_forms' => $syncedForms,
        ];
    }
}
