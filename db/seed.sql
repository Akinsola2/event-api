INSERT INTO authors (name) VALUES
  ('Chinua Achebe'),
  ('Jane Austen'),
  ('George Orwell'),
  ('J. R. R. Tolkien'),
  ('Agatha Christie');

INSERT INTO books (title, year, author_id)
SELECT seed.title, seed.publication_year, authors.id
FROM (
  VALUES
    ('Things Fall Apart', 1958, 'Chinua Achebe'),
    ('No Longer at Ease', 1960, 'Chinua Achebe'),
    ('Pride and Prejudice', 1813, 'Jane Austen'),
    ('Emma', 1815, 'Jane Austen'),
    ('Nineteen Eighty-Four', 1949, 'George Orwell'),
    ('Animal Farm', 1945, 'George Orwell'),
    ('The Hobbit', 1937, 'J. R. R. Tolkien'),
    ('The Fellowship of the Ring', 1954, 'J. R. R. Tolkien'),
    ('Murder on the Orient Express', 1934, 'Agatha Christie'),
    ('And Then There Were None', 1939, 'Agatha Christie')
) AS seed(title, publication_year, author_name)
JOIN authors ON authors.name = seed.author_name;

INSERT INTO members (name, phone) VALUES
  ('Bola Ade', NULL),
  ('Tunde Okafor', NULL),
  ('Adaeze Bello', NULL),
  ('Chika Nwosu', NULL),
  ('Femi Adebayo', NULL);

INSERT INTO loans (book_id, member_id, borrowed_on, due_on, returned_on)
SELECT books.id, members.id, CURRENT_DATE, CURRENT_DATE + 14, NULL
FROM (
  VALUES
    ('Things Fall Apart', 'Chinua Achebe', 'Bola Ade'),
    ('The Hobbit', 'J. R. R. Tolkien', 'Tunde Okafor')
) AS seed(book_title, author_name, member_name)
JOIN authors ON authors.name = seed.author_name
JOIN books ON books.title = seed.book_title AND books.author_id = authors.id
JOIN members ON members.name = seed.member_name;

INSERT INTO loans (book_id, member_id, borrowed_on, due_on, returned_on)
SELECT books.id, members.id, CURRENT_DATE - 21, CURRENT_DATE - 7, CURRENT_DATE - 14
FROM authors
JOIN books ON books.author_id = authors.id
JOIN members ON members.name = 'Adaeze Bello'
WHERE authors.name = 'Jane Austen'
  AND books.title = 'Pride and Prejudice';

INSERT INTO events (title, description, starts_at, capacity)
SELECT
  seed.title,
  seed.description,
  CURRENT_DATE + seed.days_after + seed.event_time,
  seed.capacity
FROM (
  VALUES
    (
      'New Reader Welcome & Library Tour',
      'Meet the library team, explore the collection, and learn how to get started.',
      7,
      TIME '10:00',
      15
    ),
    (
      'Kids'' Story Hour',
      'An afternoon of read-aloud stories and activities for young readers.',
      9,
      TIME '15:00',
      16
    ),
    (
      'Community Reading Circle',
      'Share a favorite passage and discover a new book with fellow readers.',
      14,
      TIME '17:00',
      12
    ),
    (
      'Poetry Open Mic',
      'Read an original poem or a favorite piece in a relaxed, welcoming setting.',
      16,
      TIME '18:30',
      20
    ),
    (
      'Writing Your First Short Story',
      'A welcoming workshop with prompts and practical storytelling exercises.',
      34,
      TIME '18:00',
      10
    ),
    (
      'Book Discussion: Things Fall Apart',
      'Join a guided conversation about Chinua Achebe''s classic novel.',
      41,
      TIME '17:30',
      14
    ),
    (
      'Digital Research Skills',
      'Learn practical techniques for finding and evaluating reliable sources.',
      44,
      TIME '11:00',
      12
    ),
    (
      'Local History & Archives',
      'Discover how to research local history using library archives and records.',
      48,
      TIME '14:00',
      10
    )
) AS seed(title, description, days_after, event_time, capacity)
WHERE NOT EXISTS (
  SELECT 1
  FROM events existing
  WHERE existing.title = seed.title
);
