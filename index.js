
import jwt from "jsonwebtoken";
import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import { MongoClient, ServerApiVersion, ObjectId } from 'mongodb'
// const jwt = require("jsonwebtoken");

const app = express();
const port = process.env.PORT || 5000;


app.use(
  cors({
    origin: [process.env.CLIENT_URL],
    credentials: true,
  })
);
app.use(express.json());

const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// JWT Verification Middleware
const verifyJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized access: Missing token" });
  }
  const token = authHeader.split(" ")[1];
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: "Forbidden access: Invalid token" });
    }
    req.user = decoded;
    next();
  });
};

async function run() {
  try {
    const db = client.db("bookNook");
    const booksCollection = db.collection("books");
    const borrowsCollection = db.collection("borrows");

    // Helper endpoint to issue JWT token for authenticated BetterAuth sessions
    app.post("/jwt", async (req, res) => {
      const { email } = req.body;
      if (!email) return res.status(400).json({ message: "Email is required" });
      const token = jwt.sign({ email }, process.env.JWT_SECRET, { expiresIn: "7d" });
      res.json({ token });
    });

    // 1. GET /books - Get all books (Public, supports limit, sort, & email filtering)
    app.get("/books", async (req, res) => {
      try {
        const { limit, email } = req.query;
        const query = email ? { userEmail: email } : {};
        let cursor = booksCollection.find(query).sort({ createdAt: -1 });
        if (limit) {
          cursor = cursor.limit(parseInt(limit));
        }
        const books = await cursor.toArray();
        res.json(books);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch books", error: error.message });
      }
    });

    // 2. GET /books/:id - Get one book (Protected)
    app.get("/books/:id",  async (req, res) => {
      try {
        const { id } = req.params;
        const book = await booksCollection.findOne({ _id: new ObjectId(id) });
        if (!book) return res.status(404).json({ message: "Book not found" });
        res.json(book);
      } catch (error) {
        res.status(500).json({ message: "Error fetching book details" });
      }
    });

      // 3. POST /books - Add a book (Protected)
    app.post("/books",  async (req, res) => {
      try {
        const { title, author, category, image, description, totalCopies, userName, userEmail } = req.body;
        const newBook = {
          title,
          author,
          category,
          image,
          description,
          totalCopies: parseInt(totalCopies, 10) || 1,
          userName,
          userEmail,
          createdAt: new Date().toISOString(),
        };
        const result = await booksCollection.insertOne(newBook);
        res.status(201).json({ ...newBook, _id: result.insertedId });
      } catch (error) {
        res.status(500).json({ message: "Failed to add book" });
      }
    });


    // 4. PATCH /books/:id - Update a book (Protected)
    app.patch("/books/:id",  async (req, res) => {
      try {
        const { id } = req.params;
        const { title, author, category, image, description, totalCopies } = req.body;
        const existingBook = await booksCollection.findOne({ _id: new ObjectId(id) });

        if (!existingBook) return res.status(404).json({ message: "Book not found" });
        if (existingBook.userEmail !== req.user.email) {
          return res.status(403).json({ message: "You can only update your own books" });
        }

        const updatedDoc = {
          $set: {
            title,
            author,
            category,
            image,
            description,
            totalCopies: parseInt(totalCopies, 10),
          },
        };
        const result = await booksCollection.updateOne({ _id: new ObjectId(id) }, updatedDoc);
        res.json(result);
      } catch (error) {
        res.status(500).json({ message: "Failed to update book" });
      }
    });


    console.log("Connected to MongoDB successfully!");
  } finally {
    // Keep connection alive
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("BookNook API Server is running.");
});

app.listen(port, () => {
  console.log(`BookNook Server listening on port ${port}`);
});