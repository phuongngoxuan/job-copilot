"""Maps the many spellings of a skill found in JDs to one canonical name (design.md 6.2).

Why a plain dict instead of fuzzy matching or an LLM: it is deterministic, free, testable, and
a wrong mapping is fixed by editing one line. Unknown skills pass through lowercased, so the
table only needs the aliases that actually cause duplicates — it grows as new JDs show them.
"""

import unicodedata

# Keys must already be in "clean" form (lowercase, single spaces) because lookups use
# `_clean(raw)`; a test enforces this. Canonical values must map to themselves (fixed points).
ALIASES: dict[str, str] = {
    # JavaScript / TypeScript ecosystem
    "javascript": "javascript",
    "js": "javascript",
    "es6": "javascript",
    "ecmascript": "javascript",
    "typescript": "typescript",
    "ts": "typescript",
    "react": "react",
    "reactjs": "react",
    "react.js": "react",
    "react js": "react",
    "react native": "react native",
    "react-native": "react native",
    "reactnative": "react native",
    "nodejs": "nodejs",
    "node.js": "nodejs",
    "node": "nodejs",
    "node js": "nodejs",
    "nestjs": "nestjs",
    "nest.js": "nestjs",
    "nest": "nestjs",
    "expressjs": "express",
    "express.js": "express",
    "express": "express",
    "nextjs": "nextjs",
    "next.js": "nextjs",
    "vue": "vue",
    "vuejs": "vue",
    "vue.js": "vue",
    "angular": "angular",
    "angularjs": "angular",
    "redux": "redux",
    "tailwind": "tailwindcss",
    "tailwindcss": "tailwindcss",
    "tailwind css": "tailwindcss",
    # Python ecosystem
    "python": "python",
    "python3": "python",
    "py": "python",
    "fastapi": "fastapi",
    "fast api": "fastapi",
    "django": "django",
    "flask": "flask",
    "pandas": "pandas",
    "numpy": "numpy",
    "pytorch": "pytorch",
    "torch": "pytorch",
    "tensorflow": "tensorflow",
    # No "tf" alias on purpose: it means Terraform as often as TensorFlow.
    "scikit-learn": "scikit-learn",
    "sklearn": "scikit-learn",
    "scikit learn": "scikit-learn",
    # Other languages / frameworks
    "go": "go",
    "golang": "go",
    "java": "java",
    "spring boot": "spring boot",
    "spring": "spring boot",
    "springboot": "spring boot",
    "c#": "c#",
    "csharp": "c#",
    ".net": ".net",
    "dotnet": ".net",
    ".net core": ".net",
    "asp.net": ".net",
    "php": "php",
    "laravel": "laravel",
    # Databases
    "postgresql": "postgresql",
    "postgres": "postgresql",
    "psql": "postgresql",
    "mysql": "mysql",
    "mongodb": "mongodb",
    "mongo": "mongodb",
    "redis": "redis",
    "elasticsearch": "elasticsearch",
    "elastic search": "elasticsearch",
    "sql server": "sql server",
    "mssql": "sql server",
    "pgvector": "pgvector",
    # Cloud / DevOps
    "aws": "aws",
    "amazon web services": "aws",
    "gcp": "gcp",
    "google cloud": "gcp",
    "google cloud platform": "gcp",
    "azure": "azure",
    "microsoft azure": "azure",
    "docker": "docker",
    "kubernetes": "kubernetes",
    "k8s": "kubernetes",
    "ci/cd": "ci/cd",
    "cicd": "ci/cd",
    "ci cd": "ci/cd",
    "terraform": "terraform",
    "git": "git",
    "linux": "linux",
    # Messaging / APIs
    "kafka": "kafka",
    "apache kafka": "kafka",
    "rabbitmq": "rabbitmq",
    "graphql": "graphql",
    "rest": "rest api",
    "restful": "rest api",
    "rest api": "rest api",
    "restful api": "rest api",
    "microservice": "microservices",
    "microservices": "microservices",
    # AI
    "llm": "llm",
    "llms": "llm",
    "large language model": "llm",
    "large language models": "llm",
    "rag": "rag",
    "retrieval augmented generation": "rag",
    "retrieval-augmented generation": "rag",
    "machine learning": "machine learning",
    "ml": "machine learning",
    "deep learning": "deep learning",
    "dl": "deep learning",
    "nlp": "nlp",
    "natural language processing": "nlp",
    "langchain": "langchain",
    "openai api": "openai api",
    "prompt engineering": "prompt engineering",
}


def _clean(raw: str) -> str:
    # NFC first: Vietnamese diacritics can arrive composed or decomposed depending on the source
    # (macOS clipboard vs LLM output), and the two forms are different strings.
    # Collapsing internal whitespace makes "Spring   Boot" and "spring boot" the same key.
    return " ".join(unicodedata.normalize("NFC", raw).lower().split())


def normalize_one(raw: str) -> str:
    """Canonical name for one skill; unknown skills are returned cleaned (lowercased, trimmed)."""
    cleaned = _clean(raw)
    return ALIASES.get(cleaned, cleaned)


def normalize(skills: list[str]) -> list[str]:
    """Normalize a list of skills: map aliases, drop blanks and duplicates, keep first-seen order.

    Order is kept because the extractor lists skills roughly by importance in the JD.
    """
    result: list[str] = []
    seen: set[str] = set()
    for raw in skills:
        skill = normalize_one(raw)
        if skill and skill not in seen:
            seen.add(skill)
            result.append(skill)
    return result
