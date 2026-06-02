function registerTechnician() {
  const tech = {
    id: Date.now(),
    name: techName.value,
    role: techRole.value,
    experience: techExperience.value,
    skills: techSkills.value,
    contact: techContact.value
  };

  const techs = JSON.parse(localStorage.getItem("Technicians")) || [];
  techs.push(tech);
  localStorage.setItem("Technicians", JSON.stringify(techs));

  renderTechnicians();
}

function renderTechnicians() {
  const list = document.getElementById("TechnicianList");
  if (!list) return;

  const techs = JSON.parse(localStorage.getItem("Technicians")) || [];
  list.innerHTML = "";

  techs.forEach(t => {
    list.innerHTML += `
      <div class="tech-card">
        <h3>${t.name}</h3>
        <p><b>Role:</b> ${t.role}</p>
        <p><b>Experience:</b> ${t.experience}</p>
        <p><b>Skills:</b> ${t.skills}</p>
        <p><b>Contact:</b> ${t.contact || "N/A"}</p>
        <button onclick="createRoom('${t.id}')">Create Room Code</button>
      </div>
    `;
  });
}

function createRoom(techId) {
  const roomCode = Math.floor(10000 + Math.random() * 90000);
  window.location.href = `index.html?role=Technician&room=${roomCode}&tech=${techId}`;
}

document.addEventListener("DOMContentLoaded", renderTechnicians);
