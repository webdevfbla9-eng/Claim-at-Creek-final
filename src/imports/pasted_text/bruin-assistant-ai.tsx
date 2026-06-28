Create "Bruin Assistant" AI for Lost & Found Website

Build a production-ready AI assistant called Bruin Assistant that is fully integrated into my existing Lost & Found website. Do not use mock data or placeholder APIs. Everything should connect to my existing Supabase backend.

Primary Goals

The assistant should have two major capabilities:

1. AI Report Assistant

The assistant should behave like ChatGPT inside a floating chat widget.

Users can:

upload one or more images
type naturally
answer conversational questions

Instead of making the user manually complete the Lost Item form, the assistant should automatically gather the required information and populate every field.

Example:

User:

I lost my black AirPods Pro yesterday somewhere near the library.

The assistant should ask follow-up questions only when necessary, such as:

Which library?
Do you have a case on them?
Any identifying marks?
Approximately what time?
Do you have a photo?

Once enough information is collected, automatically populate the existing Lost Item form with:

Item name
Category
Brand
Primary color
Secondary color
Description
Date lost
Time lost
Building
Exact location
Distinguishing features
Contact information
Uploaded images

The user should always be able to edit the generated values before submitting.

2. AI Image Understanding

When a user uploads an image, analyze it automatically.

Extract as much information as possible.

Examples:

Image of AirPods:

Automatically detect:

AirPods Pro
Apple
White
Charging case
Silicone tips
Generation if possible

Image of backpack:

Detect:

backpack
black
Nike
zipper count
logos
keychains
water bottle pocket
laptop sleeve
condition

Use image recognition to fill the report without asking unnecessary questions.

If confidence is low, politely ask the user to confirm.

Automatic Database Matching

While the conversation is happening, continuously search the Supabase table called:

found_items

Never use mock data.

Every time new information becomes available, perform another search.

Search using combinations of:

category
item name
brand
colors
building
location
date
keywords
AI-generated embeddings if available
fuzzy text matching

The search should become more accurate as the conversation progresses.

Potential Match Detection

If similar found items exist, immediately display a beautiful section inside the assistant.

Title:

✨ Potential Match Found

Display cards showing:

Item photo
Item name
Confidence score
Building found
Date found
Short description

Each card should have

View Details

and

This Looks Like Mine

buttons.

Cards should animate into view.

Matching Logic

Use semantic matching instead of exact text.

Examples that should match:

"AirPods"

"Apple earbuds"

"Wireless earbuds"

"Apple AirPods Pro"

should all be considered similar.

Also compare

colors
brands
locations
dates
descriptions

Generate a confidence score between 0–100%.

Assistant Workflow

Conversation:

User uploads image

↓

AI analyzes image

↓

Extracts details

↓

Asks missing questions

↓

Autofills report

↓

Searches found_items table

↓

Shows potential matches live

↓

Allows user to continue editing

↓

Submits report

User Interface

The assistant should appear as a modern floating chat panel.

Use my website colors:

Primary Coral

#FF746C

Primary Blue

#54A5D5

Design style:

modern
rounded corners
glassmorphism
subtle shadows
smooth animations
typing indicator
AI avatar
animated loading dots

Suggested welcome message:

👋 Hi! I'm Bruin Assistant. Tell me what you lost or upload a photo, and I'll fill out your report and instantly check if someone has already found it.

Integration Requirements

Use my existing Supabase project.

Read from:

found_items

Populate my existing Lost Item form.

Do not create duplicate forms.

Do not use local storage.

Do not generate fake records.

Use real Supabase queries.

AI Behavior

The assistant should:

understand natural language
remember previous answers during the conversation
avoid asking questions that can be inferred from uploaded images
continuously update the form in real time
continuously search the database as new information is learned
provide friendly, conversational responses
explain when it finds potential matches
allow users to review and edit all generated values before submission
Technical Requirements
Connect directly to the existing Supabase backend.
Query the found_items table in real time using filters and fuzzy matching.
Support image uploads and AI vision analysis to extract object details.
Auto-fill the existing report form without creating a duplicate.
Re-run matching automatically whenever the AI learns new details.
Display match confidence scores and responsive result cards.
Ensure the interface is mobile-friendly, accessible, and consistent with the rest of the site's design system.

The final result should feel like a polished, production-ready AI concierge that dramatically reduces the effort of reporting a lost item while proactively finding possible matches before the report is even submitted.