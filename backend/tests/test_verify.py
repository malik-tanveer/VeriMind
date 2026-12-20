from app.services.verify import verify
def test_missing(): assert verify("Mars is blue",[])["status"]=="NOT FOUND IN UPLOADED SOURCES"
def test_found(): assert verify("Revenue was 20",[{"text":"Revenue: 20"}])["status"]!="NOT FOUND IN UPLOADED SOURCES"
