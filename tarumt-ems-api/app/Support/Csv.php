<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.5 Participant & Capacity Management
 *           2.8 Attendance Report Generation
 *           2.9 Reminders & Event Analytics
 * Purpose:  CSV export helper, including protection against spreadsheet formula injection.
 */

namespace App\Support;

/**
 * CSV helpers shared by Module 4's exports.
 *
 * Security note (CSV / formula injection): a cell that starts with = + - @
 * is run as a formula when the file is opened in Excel or Sheets, so a name
 * like `=HYPERLINK(...)` typed into a profile could execute on the
 * organiser's computer. Prefixing such cells with an apostrophe makes the
 * spreadsheet treat them as plain text.
 */
final class Csv
{
    public static function safe(mixed $value): string
    {
        $value = (string) $value;

        if ($value !== '' && str_contains('=+-@', $value[0])) {
            return "'".$value;
        }

        return $value;
    }
}
