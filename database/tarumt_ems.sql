-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: tarumt_ems_submission
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `tarumt_ems_submission`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `tarumt_ems_submission` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;

USE `tarumt_ems_submission`;

--
-- Table structure for table `account_audit_logs`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `account_audit_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` bigint(20) unsigned NOT NULL,
  `target_user_id` bigint(20) unsigned NOT NULL,
  `action` varchar(40) NOT NULL,
  `old_value` varchar(40) DEFAULT NULL,
  `new_value` varchar(40) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `account_audit_logs_actor_id_index` (`actor_id`),
  KEY `account_audit_logs_target_user_id_index` (`target_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `account_audit_logs`
--

LOCK TABLES `account_audit_logs` WRITE;
/*!40000 ALTER TABLE `account_audit_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `account_audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attendance_logs`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attendance_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `registration_id` bigint(20) unsigned NOT NULL,
  `schedule_id` bigint(20) unsigned DEFAULT NULL,
  `checked_in_by` bigint(20) unsigned DEFAULT NULL,
  `check_in_method` enum('qr_scan','manual') NOT NULL DEFAULT 'qr_scan',
  `checked_in_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `attendance_logs_registration_id_schedule_id_unique` (`registration_id`,`schedule_id`),
  KEY `attendance_logs_schedule_id_foreign` (`schedule_id`),
  KEY `attendance_logs_checked_in_by_foreign` (`checked_in_by`),
  CONSTRAINT `attendance_logs_checked_in_by_foreign` FOREIGN KEY (`checked_in_by`) REFERENCES `users` (`id`),
  CONSTRAINT `attendance_logs_registration_id_foreign` FOREIGN KEY (`registration_id`) REFERENCES `event_registrations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `attendance_logs_schedule_id_foreign` FOREIGN KEY (`schedule_id`) REFERENCES `event_schedules` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attendance_logs`
--

LOCK TABLES `attendance_logs` WRITE;
/*!40000 ALTER TABLE `attendance_logs` DISABLE KEYS */;
INSERT INTO `attendance_logs` VALUES (1,3,2,6,'manual','2026-12-10 18:00:00');
/*!40000 ALTER TABLE `attendance_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cache`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cache` (
  `key` varchar(255) NOT NULL,
  `value` mediumtext NOT NULL,
  `expiration` int(11) NOT NULL,
  PRIMARY KEY (`key`),
  KEY `cache_expiration_index` (`expiration`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cache`
--

LOCK TABLES `cache` WRITE;
/*!40000 ALTER TABLE `cache` DISABLE KEYS */;
/*!40000 ALTER TABLE `cache` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cache_locks`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cache_locks` (
  `key` varchar(255) NOT NULL,
  `owner` varchar(255) NOT NULL,
  `expiration` int(11) NOT NULL,
  PRIMARY KEY (`key`),
  KEY `cache_locks_expiration_index` (`expiration`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cache_locks`
--

LOCK TABLES `cache_locks` WRITE;
/*!40000 ALTER TABLE `cache_locks` DISABLE KEYS */;
/*!40000 ALTER TABLE `cache_locks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_approvals`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_approvals` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `admin_id` bigint(20) unsigned NOT NULL,
  `decision` enum('approved','rejected','revision_requested') NOT NULL,
  `remarks` text DEFAULT NULL,
  `decided_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `event_approvals_event_id_foreign` (`event_id`),
  KEY `event_approvals_admin_id_foreign` (`admin_id`),
  CONSTRAINT `event_approvals_admin_id_foreign` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`),
  CONSTRAINT `event_approvals_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_approvals`
--

LOCK TABLES `event_approvals` WRITE;
/*!40000 ALTER TABLE `event_approvals` DISABLE KEYS */;
INSERT INTO `event_approvals` VALUES (1,1,1,'approved','Approved for the team demo.','2026-12-05 18:00:00'),(2,2,1,'approved','Approved for the team demo.','2026-12-02 18:00:00'),(3,4,1,'approved','Approved for the team demo.','2026-12-10 18:00:00'),(4,5,1,'approved','Approved for the team demo.','2026-12-13 18:00:00'),(5,7,1,'revision_requested','Please clarify the activity schedule.','2026-12-18 18:00:00'),(6,8,1,'approved','Approved for the team demo.','2026-12-21 18:00:00'),(7,9,1,'approved','Approved for the team demo.','2026-12-23 18:00:00');
/*!40000 ALTER TABLE `event_approvals` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_categories`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_categories` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_categories_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_categories`
--

LOCK TABLES `event_categories` WRITE;
/*!40000 ALTER TABLE `event_categories` DISABLE KEYS */;
INSERT INTO `event_categories` VALUES (1,'Workshop',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,'Campus Life',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(3,'Sports',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `event_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_certificate_settings`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_certificate_settings` (
  `event_id` bigint(20) unsigned NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 0,
  `minimum_percentage` tinyint(3) unsigned NOT NULL DEFAULT 100,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`event_id`),
  CONSTRAINT `event_certificate_settings_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_certificate_settings`
--

LOCK TABLES `event_certificate_settings` WRITE;
/*!40000 ALTER TABLE `event_certificate_settings` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_certificate_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_certificates`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_certificates` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `registration_id` bigint(20) unsigned NOT NULL,
  `reference` char(36) NOT NULL,
  `recipient_name` varchar(255) NOT NULL,
  `event_title` varchar(255) NOT NULL,
  `event_ended_at` datetime NOT NULL,
  `issued_by` bigint(20) unsigned NOT NULL,
  `issued_at` datetime NOT NULL,
  `revoked_at` datetime DEFAULT NULL,
  `revoked_by` bigint(20) unsigned DEFAULT NULL,
  `revocation_reason` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_certificates_registration_id_unique` (`registration_id`),
  UNIQUE KEY `event_certificates_reference_unique` (`reference`),
  KEY `event_certificates_issued_by_foreign` (`issued_by`),
  KEY `event_certificates_revoked_by_foreign` (`revoked_by`),
  CONSTRAINT `event_certificates_issued_by_foreign` FOREIGN KEY (`issued_by`) REFERENCES `users` (`id`),
  CONSTRAINT `event_certificates_registration_id_foreign` FOREIGN KEY (`registration_id`) REFERENCES `event_registrations` (`id`),
  CONSTRAINT `event_certificates_revoked_by_foreign` FOREIGN KEY (`revoked_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_certificates`
--

LOCK TABLES `event_certificates` WRITE;
/*!40000 ALTER TABLE `event_certificates` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_certificates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_images`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_images` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `type` enum('banner','gallery') NOT NULL DEFAULT 'banner',
  `image_data` longtext NOT NULL,
  `mime_type` varchar(50) NOT NULL,
  `file_size` int(10) unsigned NOT NULL,
  `caption` varchar(255) DEFAULT NULL,
  `sort_order` int(10) unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `event_images_event_id_type_index` (`event_id`,`type`),
  CONSTRAINT `event_images_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_images`
--

LOCK TABLES `event_images` WRITE;
/*!40000 ALTER TABLE `event_images` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_registrations`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_registrations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned NOT NULL,
  `qr_token` varchar(64) NOT NULL,
  `status` enum('registered','waitlisted','cancelled') NOT NULL DEFAULT 'registered',
  `waitlist_position` int(10) unsigned DEFAULT NULL,
  `registered_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `cancelled_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_registrations_event_id_user_id_unique` (`event_id`,`user_id`),
  UNIQUE KEY `event_registrations_qr_token_unique` (`qr_token`),
  KEY `event_registrations_user_id_foreign` (`user_id`),
  KEY `event_registrations_event_id_status_waitlist_position_index` (`event_id`,`status`,`waitlist_position`),
  CONSTRAINT `event_registrations_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `event_registrations_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_registrations`
--

LOCK TABLES `event_registrations` WRITE;
/*!40000 ALTER TABLE `event_registrations` DISABLE KEYS */;
INSERT INTO `event_registrations` VALUES (1,1,4,'2KdG3w1r8evmd5doCfgjX8Sz9lLB0h5CAVYUJqCjpi6Vl6YfgxfShpjVcJ9UqxOK','registered',NULL,'2026-12-12 08:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,1,5,'lcPvQnR4vpQk0oq2qxKEepr08ucs6UQIQ6riLXtftyDhvNmPFidji0RO6Ejht1y9','waitlisted',1,'2026-12-12 08:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(3,2,4,'J8ujbrxQNEiB1VHSfjvkn4iquksRVn0T57YaKahjVSKB0CPlrk7uiDqFkvWyvkI4','registered',NULL,'2026-12-09 08:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `event_registrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_reminder_logs`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_reminder_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `registration_id` bigint(20) unsigned NOT NULL,
  `schedule_id` bigint(20) unsigned NOT NULL,
  `starts_at` datetime NOT NULL,
  `hours_before` tinyint(3) unsigned NOT NULL,
  `status` varchar(16) NOT NULL,
  `attempts` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `next_attempt_at` datetime DEFAULT NULL,
  `sent_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reminder_occurrence_unique` (`registration_id`,`schedule_id`,`starts_at`,`hours_before`),
  KEY `event_reminder_logs_schedule_id_foreign` (`schedule_id`),
  CONSTRAINT `event_reminder_logs_registration_id_foreign` FOREIGN KEY (`registration_id`) REFERENCES `event_registrations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `event_reminder_logs_schedule_id_foreign` FOREIGN KEY (`schedule_id`) REFERENCES `event_schedules` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_reminder_logs`
--

LOCK TABLES `event_reminder_logs` WRITE;
/*!40000 ALTER TABLE `event_reminder_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_reminder_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_resource_allocations`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_resource_allocations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `resource_id` bigint(20) unsigned NOT NULL,
  `quantity_requested` int(10) unsigned NOT NULL,
  `quantity_approved` int(10) unsigned DEFAULT NULL,
  `quantity_returned` int(10) unsigned NOT NULL DEFAULT 0,
  `quantity_missing` int(10) unsigned NOT NULL DEFAULT 0,
  `start_datetime` datetime NOT NULL,
  `end_datetime` datetime NOT NULL,
  `status` enum('pending','approved','rejected','withdrawn','collected','returned_pending','returned','missing_pending','missing') NOT NULL DEFAULT 'pending',
  `withdraw_reason` varchar(500) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `event_resource_allocations_event_id_foreign` (`event_id`),
  KEY `idx_resource_time` (`resource_id`,`status`,`start_datetime`,`end_datetime`),
  CONSTRAINT `event_resource_allocations_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `event_resource_allocations_resource_id_foreign` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_resource_allocations`
--

LOCK TABLES `event_resource_allocations` WRITE;
/*!40000 ALTER TABLE `event_resource_allocations` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_resource_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_schedules`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_schedules` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `session_title` varchar(150) DEFAULT NULL,
  `setup_start_datetime` datetime NOT NULL,
  `start_datetime` datetime DEFAULT NULL,
  `end_datetime` datetime DEFAULT NULL,
  `teardown_end_datetime` datetime NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `event_schedules_event_id_foreign` (`event_id`),
  KEY `event_schedules_start_datetime_end_datetime_index` (`start_datetime`,`end_datetime`),
  CONSTRAINT `event_schedules_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_schedules`
--

LOCK TABLES `event_schedules` WRITE;
/*!40000 ALTER TABLE `event_schedules` DISABLE KEYS */;
INSERT INTO `event_schedules` VALUES (1,1,'Main Session','2026-12-14 02:00:00','2026-12-14 02:00:00','2026-12-14 04:00:00','2026-12-14 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,2,'Main Session','2026-12-11 02:00:00','2026-12-11 02:00:00','2026-12-11 04:00:00','2026-12-11 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(3,3,'Main Session','2026-12-16 02:00:00','2026-12-16 02:00:00','2026-12-16 04:00:00','2026-12-16 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(4,4,'Day 1','2026-12-19 02:00:00','2026-12-19 02:00:00','2026-12-19 04:00:00','2026-12-19 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(5,4,'Day 2','2026-12-20 02:00:00','2026-12-20 02:00:00','2026-12-20 04:00:00','2026-12-20 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(6,5,'Day 1','2026-12-22 02:00:00','2026-12-22 02:00:00','2026-12-22 04:00:00','2026-12-22 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(7,5,'Day 2','2026-12-23 02:00:00','2026-12-23 02:00:00','2026-12-23 04:00:00','2026-12-23 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(8,6,'Main Session','2026-12-25 02:00:00','2026-12-25 02:00:00','2026-12-25 04:00:00','2026-12-25 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(9,7,'Main Session','2026-12-27 02:00:00','2026-12-27 02:00:00','2026-12-27 04:00:00','2026-12-27 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(10,8,'Main Session','2026-12-30 02:00:00','2026-12-30 02:00:00','2026-12-30 04:00:00','2026-12-30 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(11,9,'Main Session','2027-01-01 02:00:00','2027-01-01 02:00:00','2027-01-01 04:00:00','2027-01-01 04:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `event_schedules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_series`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_series` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `owner_id` bigint(20) unsigned NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_series_name_unique` (`name`),
  KEY `event_series_owner_id_foreign` (`owner_id`),
  CONSTRAINT `event_series_owner_id_foreign` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_series`
--

LOCK TABLES `event_series` WRITE;
/*!40000 ALTER TABLE `event_series` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_series` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_series_co_organizers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_series_co_organizers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `series_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_series_co_organizers_series_id_user_id_unique` (`series_id`,`user_id`),
  KEY `event_series_co_organizers_user_id_foreign` (`user_id`),
  CONSTRAINT `event_series_co_organizers_series_id_foreign` FOREIGN KEY (`series_id`) REFERENCES `event_series` (`id`) ON DELETE CASCADE,
  CONSTRAINT `event_series_co_organizers_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_series_co_organizers`
--

LOCK TABLES `event_series_co_organizers` WRITE;
/*!40000 ALTER TABLE `event_series_co_organizers` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_series_co_organizers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_staff`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_staff` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned NOT NULL,
  `status` enum('pending','approved','rejected','withdrawn','revoked') NOT NULL DEFAULT 'pending',
  `message` varchar(300) DEFAULT NULL,
  `decided_by` bigint(20) unsigned DEFAULT NULL,
  `decided_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_staff_event_id_user_id_unique` (`event_id`,`user_id`),
  KEY `event_staff_user_id_foreign` (`user_id`),
  KEY `event_staff_decided_by_foreign` (`decided_by`),
  KEY `event_staff_event_id_status_index` (`event_id`,`status`),
  CONSTRAINT `event_staff_decided_by_foreign` FOREIGN KEY (`decided_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `event_staff_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `event_staff_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_staff`
--

LOCK TABLES `event_staff` WRITE;
/*!40000 ALTER TABLE `event_staff` DISABLE KEYS */;
INSERT INTO `event_staff` VALUES (1,1,6,'approved',NULL,2,'2026-12-12 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,2,6,'approved',NULL,2,'2026-12-09 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `event_staff` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `event_status_changes`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `event_status_changes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned DEFAULT NULL,
  `event_title` varchar(200) DEFAULT NULL,
  `actor_id` bigint(20) unsigned DEFAULT NULL,
  `actor_name` varchar(150) DEFAULT NULL,
  `previous_status` varchar(32) NOT NULL,
  `new_status` varchar(32) NOT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `event_status_changes_event_id_foreign` (`event_id`),
  KEY `event_status_changes_actor_id_foreign` (`actor_id`),
  KEY `event_status_changes_created_at_id_index` (`created_at`,`id`),
  CONSTRAINT `event_status_changes_actor_id_foreign` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `event_status_changes_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `event_status_changes`
--

LOCK TABLES `event_status_changes` WRITE;
/*!40000 ALTER TABLE `event_status_changes` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_status_changes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `events`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `organizer_id` bigint(20) unsigned NOT NULL,
  `series_id` bigint(20) unsigned DEFAULT NULL,
  `category_id` bigint(20) unsigned DEFAULT NULL,
  `title` varchar(200) DEFAULT NULL,
  `edition_label` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `banner_url` varchar(255) DEFAULT NULL,
  `requires_registration` tinyint(1) NOT NULL DEFAULT 1,
  `requires_venue` tinyint(1) NOT NULL DEFAULT 1,
  `max_capacity` int(10) unsigned DEFAULT NULL,
  `registration_deadline` datetime DEFAULT NULL,
  `status` enum('draft','pending_approval','revision_requested','approved','published','cancelled','completed','suspended') NOT NULL DEFAULT 'draft',
  `cancellation_reason` text DEFAULT NULL,
  `suspension_reason` text DEFAULT NULL,
  `published_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `events_organizer_id_foreign` (`organizer_id`),
  KEY `events_category_id_foreign` (`category_id`),
  KEY `events_status_index` (`status`),
  KEY `events_series_id_foreign` (`series_id`),
  CONSTRAINT `events_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `event_categories` (`id`),
  CONSTRAINT `events_organizer_id_foreign` FOREIGN KEY (`organizer_id`) REFERENCES `users` (`id`),
  CONSTRAINT `events_series_id_foreign` FOREIGN KEY (`series_id`) REFERENCES `event_series` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `events`
--

LOCK TABLES `events` WRITE;
/*!40000 ALTER TABLE `events` DISABLE KEYS */;
INSERT INTO `events` VALUES (1,2,NULL,2,'[Team Demo] Campus Welcome Briefing',NULL,'Shared test scenario for the team.',NULL,1,1,1,NULL,'published',NULL,NULL,'2026-12-06 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,2,NULL,1,'[Team Demo] Registration & Feedback Workshop',NULL,'Shared test scenario for the team.',NULL,1,1,1,NULL,'completed',NULL,NULL,'2026-12-03 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36'),(3,2,NULL,1,'[Team Demo] Event Planning Practice',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'pending_approval',NULL,NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(4,2,NULL,1,'[Team Demo] Campus Innovation Weekend',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'approved',NULL,NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(5,3,NULL,3,'[Team Demo] Interfaculty Sports Days',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'published',NULL,NULL,'2026-12-14 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36'),(6,3,NULL,2,'[Team Demo] Student Society Meetup',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'draft',NULL,NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(7,3,NULL,1,'[Team Demo] Campus Wellness Workshop',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'revision_requested',NULL,NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36'),(8,3,NULL,3,'[Team Demo] Interfaculty Futsal Clinic',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'cancelled','Activity postponed due to a scheduling conflict.',NULL,'2026-12-22 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36'),(9,2,NULL,2,'[Team Demo] Student Leadership Forum',NULL,'Shared test scenario for the team.',NULL,1,1,30,NULL,'suspended',NULL,'Awaiting confirmation of the revised programme.','2026-12-24 16:00:00','2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `events` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `failed_jobs`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `failed_jobs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` varchar(255) NOT NULL,
  `connection` text NOT NULL,
  `queue` text NOT NULL,
  `payload` longtext NOT NULL,
  `exception` longtext NOT NULL,
  `failed_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `failed_jobs`
--

LOCK TABLES `failed_jobs` WRITE;
/*!40000 ALTER TABLE `failed_jobs` DISABLE KEYS */;
/*!40000 ALTER TABLE `failed_jobs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `feedback_answers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `feedback_answers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `submission_id` bigint(20) unsigned NOT NULL,
  `question_id` bigint(20) unsigned NOT NULL,
  `rating_value` tinyint(3) unsigned DEFAULT NULL,
  `answer_text` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `feedback_answers_submission_id_foreign` (`submission_id`),
  KEY `feedback_answers_question_id_foreign` (`question_id`),
  CONSTRAINT `feedback_answers_question_id_foreign` FOREIGN KEY (`question_id`) REFERENCES `feedback_questions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `feedback_answers_submission_id_foreign` FOREIGN KEY (`submission_id`) REFERENCES `feedback_submissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `feedback_answers`
--

LOCK TABLES `feedback_answers` WRITE;
/*!40000 ALTER TABLE `feedback_answers` DISABLE KEYS */;
INSERT INTO `feedback_answers` VALUES (1,1,4,5,NULL),(2,1,5,NULL,'The examples made it easy to follow the workshop. More hands-on time would help.'),(3,2,1,4,NULL),(4,2,2,NULL,'Exceeds Expectations'),(5,2,3,NULL,'Check-in ran smoothly. Share the setup checklist with staff earlier next time.');
/*!40000 ALTER TABLE `feedback_answers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `feedback_forms`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `feedback_forms` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned NOT NULL,
  `title` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `is_open` tinyint(1) NOT NULL DEFAULT 1,
  `closes_at` datetime DEFAULT NULL,
  `reflection_notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `feedback_forms_event_id_unique` (`event_id`),
  CONSTRAINT `feedback_forms_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `feedback_forms`
--

LOCK TABLES `feedback_forms` WRITE;
/*!40000 ALTER TABLE `feedback_forms` DISABLE KEYS */;
INSERT INTO `feedback_forms` VALUES (1,2,'Workshop Feedback',NULL,1,'2026-12-27 16:00:00',NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `feedback_forms` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `feedback_questions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `feedback_questions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `form_id` bigint(20) unsigned NOT NULL,
  `target_type` enum('event','organizer') NOT NULL DEFAULT 'event',
  `question_text` varchar(500) NOT NULL,
  `question_type` enum('rating','text','multiple_choice') NOT NULL,
  `options_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`options_json`)),
  `is_required` tinyint(1) NOT NULL DEFAULT 1,
  `display_order` int(10) unsigned NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `feedback_questions_form_id_foreign` (`form_id`),
  CONSTRAINT `feedback_questions_form_id_foreign` FOREIGN KEY (`form_id`) REFERENCES `feedback_forms` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `feedback_questions`
--

LOCK TABLES `feedback_questions` WRITE;
/*!40000 ALTER TABLE `feedback_questions` DISABLE KEYS */;
INSERT INTO `feedback_questions` VALUES (1,1,'organizer','How effectively did the organizer manage event planning, schedule, and venue coordination?','rating',NULL,1,100,'2026-12-13 22:26:36'),(2,1,'organizer','How would you rate the organizer\'s compliance with TAR UMT procedures and safety guidelines?','multiple_choice','[\"Exceeds Expectations\",\"Meets Expectations\",\"Needs Minor Improvement\",\"Unsatisfactory\"]',1,101,'2026-12-13 22:26:36'),(3,1,'organizer','Staff remarks and recommendations for the organizer:','text',NULL,0,102,'2026-12-13 22:26:36'),(4,1,'event','How useful was the workshop?','rating',NULL,1,1,'2026-12-13 22:26:36'),(5,1,'event','What could we improve for the next workshop?','text',NULL,1,2,'2026-12-13 22:26:36');
/*!40000 ALTER TABLE `feedback_questions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `feedback_submissions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `feedback_submissions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `form_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned NOT NULL,
  `evaluation_type` enum('event','organizer') NOT NULL DEFAULT 'event',
  `is_anonymous` tinyint(1) NOT NULL DEFAULT 0,
  `overall_rating` tinyint(3) unsigned NOT NULL,
  `comments` text DEFAULT NULL,
  `submitted_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `feedback_submissions_form_id_user_id_unique` (`form_id`,`user_id`),
  KEY `feedback_submissions_user_id_foreign` (`user_id`),
  CONSTRAINT `feedback_submissions_form_id_foreign` FOREIGN KEY (`form_id`) REFERENCES `feedback_forms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `feedback_submissions_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `feedback_submissions`
--

LOCK TABLES `feedback_submissions` WRITE;
/*!40000 ALTER TABLE `feedback_submissions` DISABLE KEYS */;
INSERT INTO `feedback_submissions` VALUES (1,1,4,'event',0,5,'The examples made it easy to follow the workshop. More hands-on time would help.','2026-12-10 20:15:00',NULL),(2,1,6,'organizer',1,4,'Check-in ran smoothly. Share the setup checklist with staff earlier next time.','2026-12-10 20:15:00',NULL);
/*!40000 ALTER TABLE `feedback_submissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `job_batches`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `job_batches` (
  `id` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `total_jobs` int(11) NOT NULL,
  `pending_jobs` int(11) NOT NULL,
  `failed_jobs` int(11) NOT NULL,
  `failed_job_ids` longtext NOT NULL,
  `options` mediumtext DEFAULT NULL,
  `cancelled_at` int(11) DEFAULT NULL,
  `created_at` int(11) NOT NULL,
  `finished_at` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `job_batches`
--

LOCK TABLES `job_batches` WRITE;
/*!40000 ALTER TABLE `job_batches` DISABLE KEYS */;
/*!40000 ALTER TABLE `job_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `jobs`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `jobs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `queue` varchar(255) NOT NULL,
  `payload` longtext NOT NULL,
  `attempts` tinyint(3) unsigned NOT NULL,
  `reserved_at` int(10) unsigned DEFAULT NULL,
  `available_at` int(10) unsigned NOT NULL,
  `created_at` int(10) unsigned NOT NULL,
  PRIMARY KEY (`id`),
  KEY `jobs_queue_index` (`queue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `jobs`
--

LOCK TABLES `jobs` WRITE;
/*!40000 ALTER TABLE `jobs` DISABLE KEYS */;
/*!40000 ALTER TABLE `jobs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `migrations`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `migrations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=56 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `migrations`
--

LOCK TABLES `migrations` WRITE;
/*!40000 ALTER TABLE `migrations` DISABLE KEYS */;
INSERT INTO `migrations` VALUES (1,'0000_12_05_175329_create_roles_table',1),(2,'0001_01_01_000000_create_users_table',1),(3,'0001_01_01_000001_create_cache_table',1),(4,'0001_01_01_000002_create_jobs_table',1),(5,'2026_12_05_172332_create_personal_access_tokens_table',1),(6,'2026_12_05_175329_create_event_categories_table',1),(7,'2026_12_05_175329_create_events_table',1),(8,'2026_12_05_175330_create_event_approvals_table',1),(9,'2026_12_05_175330_create_event_schedules_table',1),(10,'2026_12_05_175330_create_resources_table',1),(11,'2026_12_05_175330_create_venues_table',1),(12,'2026_12_05_175331_create_event_registrations_table',1),(13,'2026_12_05_175331_create_event_resource_allocations_table',1),(14,'2026_12_05_175331_create_venue_bookings_table',1),(15,'2026_12_05_175332_create_attendance_logs_table',1),(16,'2026_12_05_175333_create_feedback_forms_table',1),(17,'2026_12_05_175333_create_feedback_questions_table',1),(18,'2026_12_05_175333_create_feedback_submissions_table',1),(19,'2026_12_05_175338_create_feedback_answers_table',1),(20,'2026_12_07_143526_add_registration_flag_and_nullable_capacity_to_events_table',1),(21,'2026_12_08_000000_update_venues_for_hierarchy',1),(22,'2026_12_08_000001_drop_block_location_from_venues_table',1),(23,'2026_12_08_000002_make_venue_names_unique',1),(24,'2026_12_08_000003_create_venue_floor_plans_table',1),(25,'2026_12_08_095913_create_event_series_table',1),(26,'2026_12_08_095922_add_series_to_events_table',1),(27,'2026_12_08_101827_create_event_series_co_organizers_table',1),(28,'2026_12_09_000000_add_dimensions_to_venue_floor_plans',1),(29,'2026_12_09_000001_create_event_staff_table',1),(30,'2026_12_09_000001_set_venue_floor_plan_default_dimensions',1),(31,'2026_12_09_073030_add_setup_date_time_to_event_schedules_table',1),(32,'2026_12_09_094244_add_returned_pending_and_missing_to_event_resource_allocations_table',1),(33,'2026_12_09_095820_add_return_and_missing_quantities_to_event_resource_allocations_table',1),(34,'2026_12_11_032000_add_evaluation_type_to_feedback_tables',1),(35,'2026_12_11_115657_add_collected_and_missing_pending_to_event_resource_allocations_table',1),(36,'2026_12_12_000000_move_seat_count_and_add_venue_floor_plan_image',1),(37,'2026_12_12_000001_create_account_audit_logs_table',1),(38,'2026_12_12_000001_rename_venue_capacity_to_max_capacity',1),(39,'2026_12_12_000002_add_archived_at_to_users_table',1),(40,'2026_12_12_000002_add_floor_plan_type_to_venues',1),(41,'2026_12_12_000003_allow_manual_venue_bookings',1),(42,'2026_12_12_000003_create_event_certificate_tables',1),(43,'2026_12_12_000004_create_event_reminder_logs_table',1),(44,'2026_12_12_113156_create_event_images_table',1),(45,'2026_12_12_114424_make_draft_event_and_schedule_fields_nullable',1),(46,'2026_12_12_122958_add_suspended_status_to_events_table',1),(47,'2026_12_12_144503_create_user_mfa_settings_table',1),(48,'2026_12_12_150500_create_user_mfa_challenges_table',1),(49,'2026_12_12_202802_add_requires_venue_to_events_table',1),(50,'2026_12_13_025000_add_anonymity_and_reflection_to_feedback_tables',1),(51,'2026_12_13_030000_constrain_venue_status_and_remove_seat_count',1),(52,'2026_12_13_040000_create_event_status_changes_table',1),(53,'2026_12_13_063618_add_withdrawn_to_event_resource_allocations_table',1),(54,'2026_12_13_090000_create_venue_status_changes_table',1),(55,'2026_12_14_000000_make_event_schedule_setup_and_teardown_required',1);
/*!40000 ALTER TABLE `migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `password_reset_tokens`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `password_reset_tokens` (
  `email` varchar(255) NOT NULL,
  `token` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `password_reset_tokens`
--

LOCK TABLES `password_reset_tokens` WRITE;
/*!40000 ALTER TABLE `password_reset_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `password_reset_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `personal_access_tokens`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `personal_access_tokens` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `tokenable_type` varchar(255) NOT NULL,
  `tokenable_id` bigint(20) unsigned NOT NULL,
  `name` text NOT NULL,
  `token` varchar(64) NOT NULL,
  `abilities` text DEFAULT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
  KEY `personal_access_tokens_tokenable_type_tokenable_id_index` (`tokenable_type`,`tokenable_id`),
  KEY `personal_access_tokens_expires_at_index` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `personal_access_tokens`
--

LOCK TABLES `personal_access_tokens` WRITE;
/*!40000 ALTER TABLE `personal_access_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `personal_access_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `resources`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `resources` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `category` varchar(80) DEFAULT NULL,
  `total_quantity` int(10) unsigned NOT NULL DEFAULT 1,
  `status` enum('available','maintenance','retired') NOT NULL DEFAULT 'available',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `resources`
--

LOCK TABLES `resources` WRITE;
/*!40000 ALTER TABLE `resources` DISABLE KEYS */;
INSERT INTO `resources` VALUES (1,'Banquet Chair','Furniture',200,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,'Folding Table (6ft)','Furniture',40,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(3,'HD Projector & Screen','Audio Visual',8,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(4,'Wireless Handheld Microphone','Audio Visual',16,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(5,'Portable PA Speaker System','Audio Visual',6,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(6,'Extension Power Reel (10m)','Electrical',25,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(7,'Display Easel Stand','Exhibition',20,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(8,'Outdoor Canopy Tent (10x10ft)','Logistics',10,'available','2026-12-13 14:26:36','2026-12-13 14:26:36'),(9,'Walkie-Talkie Set','Communication',15,'maintenance','2026-12-13 14:26:36','2026-12-13 14:26:36'),(10,'Legacy Overhead Projector','Audio Visual',2,'retired','2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `resources` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `roles` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `roles_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'admin','System administrator who manages users, venues, bookings and event approvals.','2026-12-13 14:26:35','2026-12-13 14:26:35'),(2,'member','Registered member who can browse and register for events, and submit feedback.','2026-12-13 14:26:35','2026-12-13 14:26:35'),(3,'organizer','Event organizer who can plan events, request venues, and manage registration and attendance.','2026-12-13 14:26:35','2026-12-13 14:26:35');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sessions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sessions` (
  `id` varchar(255) NOT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `payload` longtext NOT NULL,
  `last_activity` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `sessions_user_id_index` (`user_id`),
  KEY `sessions_last_activity_index` (`last_activity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_mfa_challenges`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_mfa_challenges` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `challenge_digest` varchar(64) DEFAULT NULL,
  `payload` text NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_mfa_challenges_user_id_unique` (`user_id`),
  UNIQUE KEY `user_mfa_challenges_challenge_digest_unique` (`challenge_digest`),
  CONSTRAINT `user_mfa_challenges_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_mfa_challenges`
--

LOCK TABLES `user_mfa_challenges` WRITE;
/*!40000 ALTER TABLE `user_mfa_challenges` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_mfa_challenges` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_mfa_settings`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_mfa_settings` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `totp_secret` text NOT NULL,
  `confirmed_at` timestamp NULL DEFAULT NULL,
  `recovery_codes` text DEFAULT NULL,
  `last_used_totp_step` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_mfa_settings_user_id_unique` (`user_id`),
  CONSTRAINT `user_mfa_settings_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_mfa_settings`
--

LOCK TABLES `user_mfa_settings` WRITE;
/*!40000 ALTER TABLE `user_mfa_settings` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_mfa_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `role_id` bigint(20) unsigned NOT NULL,
  `university_id` varchar(30) NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password` varchar(255) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `faculty` varchar(100) DEFAULT NULL,
  `profile_photo_url` varchar(255) DEFAULT NULL,
  `status` enum('active','inactive','suspended') NOT NULL DEFAULT 'active',
  `last_login_at` timestamp NULL DEFAULT NULL,
  `remember_token` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `archived_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_university_id_unique` (`university_id`),
  UNIQUE KEY `users_email_unique` (`email`),
  KEY `users_role_id_foreign` (`role_id`),
  KEY `users_archived_at_index` (`archived_at`),
  CONSTRAINT `users_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,1,'TEAM-ADMIN','Team Demo Admin','admin@ems-demo.test','$2y$12$gvP/NXqbHW.nsroAxEfwbOc0WvKIcxc2f/jgwgPA/S2s/HxDncNue',NULL,NULL,NULL,'active',NULL,NULL,'2026-12-13 14:26:35','2026-12-13 14:26:35',NULL),(2,3,'TEAM-ORGANIZER','Team Demo Organizer','organizer@ems-demo.test','$2y$12$m7zTJ6tY7mVhnjQuhBG3HOHfplJ.L/f5PgOdY/tZS7pMynYwR1Jlu',NULL,NULL,NULL,'active',NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36',NULL),(3,3,'TEAM-ORGANIZER2','Team Demo Organizer 2','organizer2@ems-demo.test','$2y$12$2db2KiwEASC5XiNYYQsumeD0KHBE2fxzYS0uOhwrEYJEgGnx3YO4e',NULL,NULL,NULL,'active',NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36',NULL),(4,2,'TEAM-ATTENDEE','Team Demo Attendee','attendee@ems-demo.test','$2y$12$t8qQuwgQA7lmV64qi60SV.18g2Um4WW68fIghAGLhd4jXau.Oiw4e',NULL,NULL,NULL,'active',NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36',NULL),(5,2,'TEAM-WAITLIST','Team Demo Waitlist','waitlist@ems-demo.test','$2y$12$LWOUBdAn5dIIndKPoxAJk.tJp9ezALMnTyFxvsRJDdgStIK/3xkBW',NULL,NULL,NULL,'active',NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36',NULL),(6,2,'TEAM-STAFF','Team Demo Staff','staff@ems-demo.test','$2y$12$ACXcCMrMNGvrzpWvDwvI.ePMGEtpvu5xbTNkGZ6vLdoq83HStFcOC',NULL,NULL,NULL,'active',NULL,NULL,'2026-12-13 14:26:36','2026-12-13 14:26:36',NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `venue_bookings`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `venue_bookings` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` bigint(20) unsigned DEFAULT NULL,
  `venue_id` int(10) unsigned NOT NULL,
  `requested_by` bigint(20) unsigned NOT NULL,
  `approved_by` bigint(20) unsigned DEFAULT NULL,
  `start_datetime` datetime NOT NULL,
  `end_datetime` datetime NOT NULL,
  `status` enum('pending','approved','completed','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `venue_bookings_event_id_foreign` (`event_id`),
  KEY `venue_bookings_requested_by_foreign` (`requested_by`),
  KEY `venue_bookings_approved_by_foreign` (`approved_by`),
  KEY `idx_booking_conflict` (`venue_id`,`status`,`start_datetime`,`end_datetime`),
  CONSTRAINT `venue_bookings_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`),
  CONSTRAINT `venue_bookings_event_id_foreign` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `venue_bookings_requested_by_foreign` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`),
  CONSTRAINT `venue_bookings_venue_id_foreign` FOREIGN KEY (`venue_id`) REFERENCES `venues` (`venue_id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `venue_bookings`
--

LOCK TABLES `venue_bookings` WRITE;
/*!40000 ALTER TABLE `venue_bookings` DISABLE KEYS */;
INSERT INTO `venue_bookings` VALUES (1,1,2,2,1,'2026-12-14 02:00:00','2026-12-14 04:00:00','approved','[Team Demo] Campus Welcome Briefing – Main Session','2026-12-13 14:26:36','2026-12-13 14:26:36'),(2,2,2,2,1,'2026-12-11 02:00:00','2026-12-11 04:00:00','completed','[Team Demo] Registration & Feedback Workshop – Main Session','2026-12-13 14:26:36','2026-12-13 14:26:36'),(3,4,4,2,NULL,'2026-12-19 02:00:00','2026-12-19 04:00:00','pending','[Team Demo] Campus Innovation Weekend – Day 1','2026-12-13 14:26:36','2026-12-13 14:26:36'),(4,4,4,2,1,'2026-12-20 02:00:00','2026-12-20 04:00:00','rejected','[Team Demo] Campus Innovation Weekend – Day 2','2026-12-13 14:26:36','2026-12-13 14:26:36'),(5,5,7,3,1,'2026-12-22 02:00:00','2026-12-22 04:00:00','approved','[Team Demo] Interfaculty Sports Days – Day 1','2026-12-13 14:26:36','2026-12-13 14:26:36'),(6,5,7,3,NULL,'2026-12-23 02:00:00','2026-12-23 04:00:00','cancelled','[Team Demo] Interfaculty Sports Days – Day 2','2026-12-13 14:26:36','2026-12-13 14:26:36'),(7,NULL,6,1,1,'2026-12-17 00:00:00','2026-12-18 13:00:00','approved','[Team Demo] Two-day faculty planning meeting','2026-12-13 14:26:36','2026-12-13 14:26:36');
/*!40000 ALTER TABLE `venue_bookings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `venue_floor_plans`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `venue_floor_plans` (
  `venue_id` int(10) unsigned NOT NULL,
  `layout` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`layout`)),
  `preview_png` mediumtext NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `width` smallint(5) unsigned NOT NULL DEFAULT 1800,
  `height` smallint(5) unsigned NOT NULL DEFAULT 1800,
  PRIMARY KEY (`venue_id`),
  CONSTRAINT `venue_floor_plans_venue_id_foreign` FOREIGN KEY (`venue_id`) REFERENCES `venues` (`venue_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `venue_floor_plans`
--

LOCK TABLES `venue_floor_plans` WRITE;
/*!40000 ALTER TABLE `venue_floor_plans` DISABLE KEYS */;
/*!40000 ALTER TABLE `venue_floor_plans` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `venue_status_changes`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `venue_status_changes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `venue_id` int(10) unsigned DEFAULT NULL,
  `venue_booking_id` bigint(20) unsigned DEFAULT NULL,
  `actor_id` bigint(20) unsigned DEFAULT NULL,
  `actor_name` varchar(150) DEFAULT NULL,
  `previous_status` varchar(32) NOT NULL,
  `new_status` varchar(32) NOT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `venue_status_changes_actor_id_foreign` (`actor_id`),
  KEY `venue_status_changes_venue_id_id_index` (`venue_id`,`id`),
  KEY `venue_status_changes_venue_booking_id_id_index` (`venue_booking_id`,`id`),
  CONSTRAINT `venue_status_changes_actor_id_foreign` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `venue_status_changes_venue_booking_id_foreign` FOREIGN KEY (`venue_booking_id`) REFERENCES `venue_bookings` (`id`) ON DELETE SET NULL,
  CONSTRAINT `venue_status_changes_venue_id_foreign` FOREIGN KEY (`venue_id`) REFERENCES `venues` (`venue_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `venue_status_changes`
--

LOCK TABLES `venue_status_changes` WRITE;
/*!40000 ALTER TABLE `venue_status_changes` DISABLE KEYS */;
/*!40000 ALTER TABLE `venue_status_changes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `venues`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `venues` (
  `venue_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `venue_name` varchar(150) NOT NULL,
  `max_capacity` int(10) unsigned NOT NULL,
  `description` text DEFAULT NULL,
  `status` enum('active','inactive','maintenance') NOT NULL DEFAULT 'active',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `venue_type` varchar(255) NOT NULL DEFAULT 'Unspecified',
  `parent_venue_id` int(10) unsigned DEFAULT NULL,
  `has_children` tinyint(1) NOT NULL DEFAULT 0,
  `floor` varchar(255) DEFAULT NULL,
  `is_bookable` tinyint(1) NOT NULL DEFAULT 1,
  `floor_plan_image` mediumtext DEFAULT NULL,
  `floor_plan_type` varchar(10) DEFAULT NULL,
  PRIMARY KEY (`venue_id`),
  UNIQUE KEY `venues_venue_name_unique` (`venue_name`),
  KEY `venues_parent_venue_id_foreign` (`parent_venue_id`),
  CONSTRAINT `venues_parent_venue_id_foreign` FOREIGN KEY (`parent_venue_id`) REFERENCES `venues` (`venue_id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `venues`
--

LOCK TABLES `venues` WRITE;
/*!40000 ALTER TABLE `venues` DISABLE KEYS */;
INSERT INTO `venues` VALUES (1,'[Team Demo] Learning Centre',100,'Main venue with training and laboratory rooms.','active','2026-12-13 14:26:36','2026-12-13 14:26:36','Building',NULL,1,NULL,1,NULL,NULL),(2,'[Team Demo] Training Room',30,NULL,'active','2026-12-13 14:26:36','2026-12-13 14:26:36','Classroom',1,0,'1',1,NULL,NULL),(3,'[Team Demo] Computing Laboratory',28,NULL,'active','2026-12-13 14:26:36','2026-12-13 14:26:36','Laboratory',1,0,'2',1,NULL,NULL),(4,'[Team Demo] Auditorium',180,NULL,'active','2026-12-13 14:26:36','2026-12-13 14:26:36','Hall',NULL,0,NULL,1,NULL,NULL),(5,'[Team Demo] Seminar Hall',60,NULL,'maintenance','2026-12-13 14:26:36','2026-12-13 14:26:36','Hall',NULL,0,NULL,0,NULL,NULL),(6,'[Team Demo] Meeting Room',12,NULL,'active','2026-12-13 14:26:36','2026-12-13 14:26:36','Meeting Room',NULL,0,NULL,1,NULL,NULL),(7,'[Team Demo] Indoor Sports Court',80,NULL,'active','2026-12-13 14:26:36','2026-12-13 14:26:36','Court',NULL,0,NULL,1,NULL,NULL),(8,'[Team Demo] Outdoor Court',50,NULL,'inactive','2026-12-13 14:26:36','2026-12-13 14:26:36','Court',NULL,0,NULL,0,NULL,NULL);
/*!40000 ALTER TABLE `venues` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-14  6:29:21
