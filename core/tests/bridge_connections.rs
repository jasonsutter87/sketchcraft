//! The bridge answers a page that opens many connections at once. A browser sends a burst on its first load (six at a
//! time: each request of another origin comes after its own preflight), and every connection it keeps open holds a worker
//! thread of the HTTP server. The server's pool once queued the connections it had no idle worker for, while the idle
//! ones were already taken: the last requests of the burst were never read, and the page never got its first scene.

use sketchcraft::http::{serve_with, Options, TOKEN_HEADER};
use sketchcraft::live::Live;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{Arc, Barrier};
use std::time::Duration;

/// more than the four workers the pool starts with, and more than the six a browser opens to one host
const CONNECTIONS: usize = 16;
const ANSWER_WITHIN: Duration = Duration::from_secs(10);
const TOKEN: &str = "0123456789abcdef0123456789abcdef";

fn free_port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port()
}

#[test]
fn a_burst_of_connections_is_all_answered() {
    let dir = std::env::temp_dir().join(format!("sketchcraft-bridge-connections-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let port = free_port();
    let opts = Options { port, page: format!("http://127.0.0.1:{port}"), token_file: Some(dir.join("token")), token: Some(TOKEN.into()) };
    let doc = dir.join("live.sketchcraft");
    std::thread::spawn(move || serve_with(Live::open(doc), opts));

    let connect = move || {
        for _ in 0..100 {
            if let Ok(s) = TcpStream::connect(("127.0.0.1", port)) {
                return s;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        panic!("the bridge did not start");
    };
    // the pool's workers sit idle; then every connection of the burst arrives at once, as a page's do
    std::thread::sleep(Duration::from_millis(300));
    let barrier = Arc::new(Barrier::new(CONNECTIONS));
    let request = format!("GET /sync HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n{TOKEN_HEADER}: {TOKEN}\r\n\r\n");
    let page: Vec<_> = (0..CONNECTIONS)
        .map(|i| {
            let (barrier, request) = (barrier.clone(), request.clone());
            std::thread::spawn(move || {
                let mut s = connect();
                barrier.wait();
                s.set_read_timeout(Some(ANSWER_WITHIN)).unwrap();
                s.write_all(request.as_bytes()).unwrap();
                let mut buf = [0u8; 12];
                s.read_exact(&mut buf).unwrap_or_else(|e| panic!("connection {i} of {CONNECTIONS} was never answered: {e}"));
                assert_eq!(&buf, b"HTTP/1.1 200", "connection {i}");
                s // kept open, as a browser keeps its connections
            })
        })
        .collect();
    let kept: Vec<TcpStream> = page.into_iter().map(|t| t.join().unwrap()).collect();
    drop(kept);
    std::fs::remove_dir_all(&dir).ok();
}
